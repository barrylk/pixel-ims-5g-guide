#!/usr/bin/env python3
"""Generate a Google Pixel FACTORY firmware catalog from Google's published listing.

Fail closed: never publish URLs without a matching 64-digit SHA-256 in the same
factory-image table row. This script downloads no firmware ZIPs.
"""
import datetime as dt
import json
import re
import sys
import urllib.parse
import urllib.request
from bs4 import BeautifulSoup

SOURCE = "https://developers.google.com/android/images"
PIXELS = {
    "oriole", "raven", "bluejay", "panther", "cheetah", "lynx",
    "felix", "tangorpro", "shiba", "husky", "akita",
    "tokay", "caiman", "komodo", "comet", "tegu",
    "frankel", "blazer", "mustang", "rango"
}
SHA = re.compile(r"(?<![a-fA-F0-9])[a-fA-F0-9]{64}(?![a-fA-F0-9])")
BUILD = re.compile(r"^[A-Za-z0-9]{2,12}\.\d{6}\.\d{3}(?:\.[A-Za-z0-9]+){0,3}$")

def parse(html):
    soup = BeautifulSoup(html, "html.parser")
    records = {}
    for tr in soup.select("tr"):
        txt = tr.get_text(" ", strip=True)
        hashes = SHA.findall(txt)
        if len(set(x.lower() for x in hashes)) != 1:
            continue
        for a in tr.select("a[href]"):
            url = urllib.parse.urljoin(SOURCE, a["href"])
            parsed = urllib.parse.urlparse(url)
            if parsed.scheme != "https" or parsed.hostname != "dl.google.com" or not parsed.path.startswith("/dl/android/aosp/"):
                continue
            filename = parsed.path.rsplit("/", 1)[-1]
            match = re.fullmatch(r"([a-z0-9]+)-(.+)-factory-([a-fA-F0-9]+)\.zip", filename, re.I)
            if not match:
                continue
            code, build, digest = match.groups()
            if code not in PIXELS or not BUILD.fullmatch(build):
                continue
            # Filename + row-level checksum are explicit facts from Google's factory image page.
            # Use the original filename as the unique variant; NEVER infer a carrier from build.
            records[(code, build.upper(), filename)] = {
                "codename": code, "build": build.upper(),
                "variant": filename, "url": url,
                "sha256": hashes[0].lower()
            }
    return sorted(records.values(), key=lambda x: (x["codename"], x["build"], x["variant"]))

def main():
    req = urllib.request.Request(SOURCE, headers={"User-Agent": "Pixel-IMS-5G-firmware-catalog/1.0"})
    with urllib.request.urlopen(req, timeout=50) as response:
        source = response.url
        if not source.startswith("https://developers.google.com/"):
            raise ValueError("Unexpected source redirect")
        html = response.read(20_000_000).decode("utf-8", "replace")
    entries = parse(html)
    if not entries:
        soup = BeautifulSoup(html, "html.parser")
        links = [a.get("href", "") for a in soup.select("a[href]")]
        factory_links = [x for x in links if "factory" in x.lower() and ".zip" in x.lower()]
        candidates = [x for x in links if "dl.google.com/dl/android/aosp/" in x]
        print("Diagnostic: HTML length", len(html), "table rows", len(soup.select("tr")),
              "links", len(links), "factory ZIP candidates", len(factory_links),
              "Google AOSP links", len(candidates), flush=True)
        print("Source response URL:", source, flush=True)
        print("Page title:", soup.title.get_text(" ", strip=True) if soup.title else "no title", flush=True)
        print("Canonical:", [(x.get("rel"), x.get("href")) for x in soup.select('link[rel="canonical"]')][:2], flush=True)
        print("Body sample:", soup.get_text(" ", strip=True)[:1600], flush=True)
        print("Link samples:", links[:20], flush=True)
        print("Factory link examples:", factory_links[:3], flush=True)
        raise RuntimeError("No validated factory-image rows found: refusing to replace existing catalog")
    output = {
        "source": SOURCE,
        "generated_utc": dt.datetime.now(dt.timezone.utc).isoformat(),
        "verified_from": "Google's published factory image page (listing and SHA-256, not downloaded ZIP)",
        "entries": entries
    }
    import pathlib
    target = pathlib.Path("data/firmware.json")
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(output, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print("Catalog entries:", len(entries), "models:", len(set(e["codename"] for e in entries)))

if __name__ == "__main__":
    main()
