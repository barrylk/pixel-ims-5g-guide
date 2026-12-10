#!/usr/bin/env python3
"""Generate a Google Pixel FACTORY firmware catalog from Google's published listing.

Fail closed: never publish URLs without a matching 64-digit SHA-256 in the same
factory-image table row. This script downloads no firmware ZIPs.
"""
import argparse
import json
import re
from pathlib import Path
import urllib.parse
import urllib.request
from bs4 import BeautifulSoup

SOURCE = "https://developers.google.cn/android/images?hl=en"
DOWNLOAD_HOSTS = {"dl.google.com", "googledownloads.cn"}
PIXELS = {
    "oriole", "raven", "bluejay", "panther", "cheetah", "lynx",
    "felix", "tangorpro", "shiba", "husky", "akita",
    "tokay", "caiman", "komodo", "comet", "tegu",
    "frankel", "blazer", "mustang", "rango", "stallion"
}
SHA = re.compile(r"(?<![a-fA-F0-9])[a-fA-F0-9]{64}(?![a-fA-F0-9])")
FACTORY_FILE = re.compile(
    r"(?P<code>[a-z0-9]+)-(?P<build>[a-z0-9]+\.\d{6}\.\d{3}(?:\.[a-z0-9]+)*)"
    r"-factory-(?P<digest>[a-f0-9]{8,64})\.zip",
    re.I,
)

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

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=Path("data/firmware.json"))
    args = parser.parse_args()
    request = urllib.request.Request(SOURCE, headers={"Accept-Language": "en"})
    with urllib.request.urlopen(request, timeout=35) as response:
        source = urllib.parse.urlparse(response.url)
        if source.scheme != "https" or source.hostname != "developers.google.cn" or source.path.rstrip("/") != "/android/images":
            raise ValueError("Unexpected source redirect")
        html = response.read(20_000_000).decode("utf-8")
    entries = parse(html)
    missing = PIXELS - {entry["codename"] for entry in entries}
    if missing:
        raise RuntimeError(f"Google listing is incomplete. Missing: {', '.join(sorted(missing))}")
    payload = {"source": SOURCE, "entries": entries}
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Catalog entries: {len(entries)} across {len(PIXELS)} models")

if __name__ == "__main__":
    main()
