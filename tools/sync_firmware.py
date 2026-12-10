#!/usr/bin/env python3
"""Generate a Google Pixel factory firmware catalog from Google's published listings.

Index only factory images with a matching SHA-256. This script downloads no ZIPs.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import json
import re
import sys
from pathlib import Path
import urllib.parse
import urllib.request
from urllib.error import HTTPError
from bs4 import BeautifulSoup

SOURCE = "https://developers.google.cn/android/images?hl=en"
RELEASES = "https://developer.android.com/about/versions"
BETA_SOURCE = f"{RELEASES}/18/download"
KNOWN_BETA_SOURCES = {BETA_SOURCE, *(f"{RELEASES}/17{track}/download" for track in ("", "/qpr1", "/qpr3"))}
RELEASE_PATH = re.compile(r"/about/versions/(?P<version>\d+)(?:/qpr(?P<qpr>\d+))?(?P<page>/get|/download|/release-notes)?/?")
PIXEL_NAME = re.compile(r"Pixel (?:[6-9]|[1-9]\d+)(?:a| Pro(?: XL| Fold)?)?")
DOWNLOAD_HOSTS = {"dl.google.com", "googledownloads.cn"}
PIXELS = {
    "oriole", "raven", "bluejay", "panther", "cheetah", "lynx",
    "felix", "tangorpro", "shiba", "husky", "akita",
    "tokay", "caiman", "komodo", "comet", "tegu",
    "frankel", "blazer", "mustang", "rango", "stallion",
    "cubs", "grizzly", "kodiak", "yogi",
}
SHA = re.compile(r"(?<![a-fA-F0-9])[a-fA-F0-9]{64}(?![a-fA-F0-9])")
FACTORY_FILE = re.compile(
    r"(?P<code>[a-z0-9]+)-(?P<build>[a-z0-9]+\.\d{6}\.\d{3}(?:\.[a-z0-9]+)*)"
    r"-factory-(?P<digest>[a-f0-9]{8,64})\.zip",
    re.I,
)
BETA_FACTORY_FILE = re.compile(
    r"(?P<code>[a-z0-9]+)_beta-(?P<build>[a-z0-9]+\.\d{6}\.\d{3}(?:\.[a-z0-9]+)*)"
    r"-factory-(?P<digest>[a-f0-9]{8,64})\.zip",
    re.I,
)
BETA_DOWNLOAD_PATH = re.compile(r"/developers/android/[a-z0-9-]+/images/factory/([^/]+)")
BUILD_ID = re.compile(r"\b[A-Z0-9]+\.\d{6}\.\d{3}(?:\.[A-Z0-9]+)*\b", re.I)
MONTHS = "January February March April May June July August September October November December".split()
RELEASE_DATE = re.compile(
    r"\b(" + "|".join(f"{month[:3]}(?:{month[3:]})?" if len(month) > 3 else month for month in MONTHS)
    + r")\.? (?:(\d{1,2}),? )?(20\d{2})\b",
    re.I,
)
ANDROID_VERSION = re.compile(r"^(\d+(?:\.\d+){0,2})\b")
QPR = re.compile(r"\bQPR\s*(\d+)\b", re.I)


def reported_date(text):
    match = RELEASE_DATE.search(text)
    if not match:
        return None
    month, day, year = match.groups()
    month = next(i for i, name in enumerate(MONTHS, 1) if name[:3].lower() == month[:3].lower())
    if day is None:
        return f"{year}-{month:02}"
    try:
        return datetime(int(year), month, int(day)).date().isoformat()
    except ValueError:
        return None


def stable_metadata(label):
    metadata = {}
    version = ANDROID_VERSION.search(label)
    qpr = QPR.search(label)
    date = reported_date(label)
    if version:
        metadata["android_version"] = version[1]
    if qpr:
        metadata["qpr"] = qpr[1]
    if date:
        metadata["release_date"] = date
    return metadata


def release_metadata(html):
    releases = {}
    for table in BeautifulSoup(html, "html.parser").find_all("table"):
        fields = {}
        for row in table.find_all("tr"):
            cells = row.find_all(["td", "th"], recursive=False)
            if len(cells) == 2:
                fields[cells[0].get_text(" ", strip=True).lower()] = cells[1].get_text(" ", strip=True)
        builds = BUILD_ID.findall(fields.get("builds", "") or fields.get("build", ""))
        if not builds:
            continue
        heading = table.find_previous(["h2", "h3", "h4"])
        beta = re.fullmatch(r"Beta\s+(\d+(?:\.\d+)*)", heading.get_text(" ", strip=True), re.I) if heading else None
        metadata = {}
        date = reported_date(fields.get("release date", ""))
        if date:
            metadata["release_date"] = date
        if beta:
            metadata["beta_version"] = beta[1]
        for build in builds:
            releases[build.upper()] = metadata
    return releases


def beta_metadata(build, factory, notes):
    if build in notes:
        return notes[build]
    if build in factory:
        return factory[build]
    # A device suffix shares the release only if the factory page names that base build.
    for base in sorted(factory, key=len, reverse=True):
        if build.startswith(base + "."):
            return notes.get(base, factory[base])
    return {}

def parse(html):
    soup = BeautifulSoup(html, "html.parser")
    records = {}
    for tr in soup.select("tr"):
        cells = tr.find_all("td", recursive=False)
        if len(cells) < 3:
            continue
        variant = cells[0].get_text(" ", strip=True)
        hashes = set(x.lower() for x in SHA.findall(cells[-1].get_text(" ", strip=True)))
        if len(hashes) != 1:
            continue
        checksum = hashes.pop()
        for a in tr.select("a[href]"):
            url = urllib.parse.urljoin(SOURCE, a["href"])
            parsed = urllib.parse.urlparse(url)
            if parsed.scheme != "https" or parsed.netloc not in DOWNLOAD_HOSTS:
                continue
            filename = parsed.path.removeprefix("/dl/android/aosp/")
            match = FACTORY_FILE.fullmatch(filename)
            if not match:
                continue
            code, build, digest = match.groups()
            code, build = code.lower(), build.upper()
            # The catalog is read from Google's China mirror; both hosts serve the same file, and
            # dl.google.com is the address most networks and download managers expect.
            url = parsed._replace(netloc="dl.google.com").geturl()
            if code not in PIXELS or not checksum.startswith(digest.lower()):
                continue
            if not re.search(r"(?<![\w.])" + re.escape(build) + r"(?![\w.])", variant, re.I):
                continue
            key = (code, build, filename)
            entry = {
                "codename": code, "build": build,
                "variant": variant, "url": url, "sha256": checksum,
                **stable_metadata(variant),
            }
            if key in records and records[key] != entry:
                raise ValueError(f"Conflicting Google records for {filename}")
            records[key] = entry
    return [records[key] for key in sorted(records)]


def parse_beta(html, source, variant):
    soup = BeautifulSoup(html, "html.parser")
    records = {}
    for row in soup.select("tr[id]"):
        codename = row["id"]
        name_cell = row.find("td")
        name = name_cell.get_text(" ", strip=True) if name_cell else ""
        if codename not in PIXELS and not PIXEL_NAME.fullmatch(name):
            continue
        button = row.select_one("button[data-modal-dialog-id]")
        if button is None:
            continue
        filename = button.get_text(strip=True)
        match = BETA_FACTORY_FILE.fullmatch(filename)
        hashes = set(SHA.findall(row.get_text(" ", strip=True).lower()))
        if not match or match["code"].lower() != codename or len(hashes) != 1:
            continue
        checksum = hashes.pop()
        if not checksum.startswith(match["digest"].lower()):
            continue

        # Google's row identifies its download dialog, which holds the actual ZIP link.
        dialog_id = button["data-modal-dialog-id"]
        link = soup.find("a", id="agree-button__" + dialog_id, href=True)
        if link is None:
            continue
        url = link["href"]
        parsed = urllib.parse.urlparse(url)
        path = BETA_DOWNLOAD_PATH.fullmatch(parsed.path)
        if parsed.scheme != "https" or parsed.netloc != "dl.google.com" or not path or path[1] != filename:
            continue
        if parsed.query or parsed.fragment:
            continue
        build = match["build"].upper()
        entry = {
            "codename": codename, "build": build, "variant": variant,
            "url": url, "sha256": checksum, "download_page": f"{source}#{codename}",
            "device_name": name,
        }
        key = (codename, build, filename)
        if key in records and records[key] != entry:
            raise ValueError(f"Conflicting Google beta records for {filename}")
        records[key] = entry
    return [records[key] for key in sorted(records)]


def fetch_listing(url):
    request = urllib.request.Request(url, headers={"Accept-Language": "en"})
    expected = urllib.parse.urlparse(url)
    with urllib.request.urlopen(request, timeout=35) as response:
        source = urllib.parse.urlparse(response.url)
        if (source.scheme, source.netloc, source.path.rstrip("/")) != (
            expected.scheme, expected.netloc, expected.path.rstrip("/")
        ):
            raise ValueError("Unexpected source redirect")
        return response.read(20_000_000).decode("utf-8")


def release_pages(html, base):
    """Follow Android Developers links to recent Android release and factory pages."""
    pages = set()
    for anchor in BeautifulSoup(html, "html.parser").select("a[href]"):
        url = urllib.parse.urlparse(urllib.parse.urljoin(base, anchor["href"]))
        match = RELEASE_PATH.fullmatch(url.path)
        if url.scheme == "https" and url.netloc == "developer.android.com" and match and int(match["version"]) >= 17:
            pages.add(url._replace(path=url.path.rstrip("/"), params="", query="", fragment="").geturl())
    return pages


def read_optional(url):
    try:
        return fetch_listing(url)
    except (OSError, ValueError) as error:
        print(f"{url}: {error}", file=sys.stderr)
        return ""


def discover_sources(pool):
    candidates = set(KNOWN_BETA_SOURCES)
    pending, visited = {RELEASES}, set()
    # The Android release index links to version pages, which link to Get Android and factory downloads.
    for _ in range(4):
        batch = sorted(pending - visited)
        if not batch:
            break
        visited.update(batch)
        pending = set()
        for url, html in zip(batch, pool.map(read_optional, batch)):
            for page in release_pages(html, url):
                if page.endswith("/download"):
                    candidates.add(page)
                else:
                    pending.add(page)
    return sorted(candidates)


def read_beta_source(source):
    match = RELEASE_PATH.fullmatch(urllib.parse.urlparse(source).path)
    variant = f"Android {match['version']}"
    if match["qpr"]:
        variant += f" QPR{match['qpr']}"
    html = read_optional(source)
    entries = parse_beta(html, source, variant + " Beta")
    if not entries:
        return entries
    factory = release_metadata(html)
    notes = release_metadata(read_optional(source.removesuffix("/download") + "/release-notes"))
    for entry in entries:
        entry["android_version"] = match["version"]
        if match["qpr"]:
            entry["qpr"] = match["qpr"]
        entry.update(beta_metadata(entry["build"], factory, notes))
    return entries


def valid_previous_beta(entry):
    source = urllib.parse.urlparse(entry.get("download_page", ""))
    url = urllib.parse.urlparse(entry.get("url", ""))
    path = BETA_DOWNLOAD_PATH.fullmatch(url.path)
    file = BETA_FACTORY_FILE.fullmatch(path[1]) if path else None
    route = RELEASE_PATH.fullmatch(source.path)
    digest = entry.get("sha256", "")
    codename = entry.get("codename")
    return bool(
        file and url.scheme == "https" and url.netloc == "dl.google.com" and not (url.query or url.fragment)
        and source.scheme == "https" and source.netloc == "developer.android.com"
        and route and route["page"] == "/download" and source.fragment == codename
        and file["code"].lower() == codename and file["build"].upper() == entry.get("build")
        and re.fullmatch(r"[a-f0-9]{64}", digest) and digest.startswith(file["digest"].lower())
        and (codename in PIXELS or PIXEL_NAME.fullmatch(entry.get("device_name", "")))
    )


def zip_available(entry):
    """Check headers at Google's official endpoint without downloading the ZIP."""
    try:
        request = urllib.request.Request(entry["url"], method="HEAD")
        with urllib.request.urlopen(request, timeout=12) as response:
            return response.url == entry["url"] and response.headers.get_content_type() in {
                "application/zip", "application/octet-stream", "application/x-zip-compressed",
            }
    except HTTPError as error:
        if error.code in {404, 410}:
            return False
        raise


def merge_beta(current, previous, available):
    result = {}
    for url, entry in current.items():
        result[url] = dict(entry)
        for field in ("android_version", "qpr", "beta_version", "release_date"):
            if field in previous.get(url, {}):
                result[url].setdefault(field, previous[url][field])
    checks = [
        (url, entry) for url, entry in current.items()
        if previous.get(url, {}).get("sha256") != entry["sha256"]
    ]
    checks.extend((url, entry) for url, entry in previous.items() if url not in current)
    for (url, entry), reachable in zip(checks, available(entry for _, entry in checks)):
        if reachable and url not in current:
            result[url] = entry
        elif not reachable and url in current:
            raise RuntimeError(f"Google listed a beta ZIP that did not resolve to a downloadable archive: {url}")
    return list(result.values())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=Path("data/firmware.json"))
    parser.add_argument("--previous", type=Path, help="Previously published catalog, used to retain reachable beta builds")
    args = parser.parse_args()
    entries = parse(fetch_listing(SOURCE))
    missing = PIXELS - {entry["codename"] for entry in entries}
    if missing:
        raise RuntimeError(f"Google listing is incomplete. Missing: {', '.join(sorted(missing))}")
    previous = {}
    if args.previous:
        payload = json.loads(args.previous.read_text(encoding="utf-8"))
        previous = {entry["url"]: entry for entry in payload["entries"] if valid_previous_beta(entry)}
    with ThreadPoolExecutor(max_workers=8) as pool:
        sources, current = [], {}
        candidates = discover_sources(pool)
        for source, group in zip(candidates, pool.map(read_beta_source, candidates)):
            if not group:
                continue
            sources.append(source)
            for entry in group:
                prior = current.setdefault(entry["url"], entry)
                if prior["sha256"] != entry["sha256"]:
                    raise RuntimeError(f"Conflicting published checksums for {entry['url']}")
        if not current:
            raise RuntimeError("Google's release pages exposed no verified Pixel beta factory images")
        beta_entries = merge_beta(current, previous, lambda batch: pool.map(zip_available, batch))
    payload = {
        "source": SOURCE, "beta_sources": sources, "checked_at": datetime.now(timezone.utc).isoformat(),
        "entries": entries + beta_entries,
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Catalog entries: {len(entries)} public builds and {len(beta_entries)} beta images")

if __name__ == "__main__":
    main()
