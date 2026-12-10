#!/usr/bin/env python3
"""Generate a Google Pixel factory firmware catalog from Google's published listings.

Index only factory images with a matching SHA-256. This script downloads no ZIPs.
"""
import argparse
import json
import re
import sys
from pathlib import Path
import urllib.parse
import urllib.request
from bs4 import BeautifulSoup

SOURCE = "https://developers.google.cn/android/images?hl=en"
BETA_SOURCE = "https://developer.android.com/about/versions/18/download"
OLDER_BETA_SOURCES = {
    "https://developer.android.com/about/versions/17/download": "Android 17 Beta",
    "https://developer.android.com/about/versions/17/qpr1/download": "Android 17 QPR1 Beta",
    "https://developer.android.com/about/versions/17/qpr3/download": "Android 17 QPR3 Beta",
}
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
            if code not in PIXELS or not checksum.startswith(digest.lower()):
                continue
            if not re.search(r"(?<![\w.])" + re.escape(build) + r"(?![\w.])", variant, re.I):
                continue
            key = (code, build, filename)
            entry = {
                "codename": code, "build": build,
                "variant": variant, "url": url, "sha256": checksum,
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
        if codename not in PIXELS:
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


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=Path("data/firmware.json"))
    args = parser.parse_args()
    entries = parse(fetch_listing(SOURCE))
    missing = PIXELS - {entry["codename"] for entry in entries}
    if missing:
        raise RuntimeError(f"Google listing is incomplete. Missing: {', '.join(sorted(missing))}")
    beta_entries = parse_beta(fetch_listing(BETA_SOURCE), BETA_SOURCE, "Android 18 Beta")
    if not beta_entries:
        raise RuntimeError("Google's Android 18 listing exposed no verified Pixel beta factory images")
    sources = [BETA_SOURCE]
    beta_urls = {entry["url"] for entry in beta_entries}
    for source, variant in OLDER_BETA_SOURCES.items():
        try:
            older_entries = parse_beta(fetch_listing(source), source, variant)
        except (OSError, ValueError) as error:
            print(f"Could not read {source}: {error}", file=sys.stderr)
            continue
        if not older_entries:
            print(f"No beta images listed at {source}", file=sys.stderr)
            continue
        sources.append(source)
        beta_entries.extend(entry for entry in older_entries if entry["url"] not in beta_urls)
        beta_urls.update(entry["url"] for entry in older_entries)
    payload = {"source": SOURCE, "beta_sources": sources, "entries": entries + beta_entries}
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Catalog entries: {len(entries)} public builds and {len(beta_entries)} beta images")

if __name__ == "__main__":
    main()
