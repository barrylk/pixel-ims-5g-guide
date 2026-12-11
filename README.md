# Pixel IMS 5G Guide

A bilingual English and Sinhala guide for the [Pixel IMS 5G app](https://github.com/barrylk/Pixel-IMS-5G), Tensor Pixel rooting, Play Integrity and 5G diagnostics.

## Preview locally

From the repository root:

```sh
python -m pip install beautifulsoup4==4.12.3
python tools/sync_firmware.py
python -m http.server 8000
```

Open http://localhost:8000/. To run the catalog tests:

```sh
python -m unittest discover -s tools -p 'test_sync_firmware.py'
```

## Firmware and deployment

The [Google Developers regional factory-image listing](https://developers.google.cn/android/images?hl=en) exposes the download table and published SHA-256 values without an interactive prompt. The catalog preserves Google’s variant label and uses `dl.google.com` for stable factory-image downloads. It validates the build against the row and factory filename, and checks the checksum prefix from the filename. It indexes published checksums without downloading the ZIPs. Compare a downloaded ZIP’s SHA-256 before using it.

The catalog discovers beta and quarterly factory-image pages from Google’s [Android Releases index](https://developer.android.com/about/versions), with known Android 17 and 18 pages as fallbacks. Every newly indexed beta ZIP must match its Google listing, device codename, complete build and published SHA-256, and respond at Google’s ZIP endpoint. When Google replaces a listing, older verified beta entries stay available while the official ZIP responds. A newly listed Pixel can appear in the finder before the rooting guide has model-specific instructions for it.

The finder selects a single exact match automatically and shows a variant selector when there are several matches. For beta images, readers can review Google’s terms in the guide before opening the direct Google-hosted ZIP link.

Stable and beta build lists show Android versions and Google’s published release dates, newest first. Beta numbers are matched by build ID against the release notes. Dates follow Google’s published precision, including month-only dates for stable images.

The GitHub Pages workflow refreshes the catalog every six hours, on pushes to main and on demand. It builds the site and catalog together. A failed extraction leaves the previous deployment in place.

The guide is also live on [Cloudflare Pages](https://pixelims5g-guide.pages.dev/). Its two JSON endpoints serve the published catalog and APK metadata from that same workflow, with a short edge cache and a bundled snapshot for upstream outages.

To publish a guide update on Cloudflare, stage the site files and assets in a deployment directory. Copy both files from `cloudflare/` into its root and bundle the current GitHub Pages `data/firmware.json` and `data/app-release.json` under `data/` for the fallback. Deploy the directory with an authenticated Wrangler session.

```sh
wrangler pages deploy <directory> --project-name pixelims5g-guide --branch main
```

The KernelSU Next LKM guidance references the KMI assets from v3.4.2 and needs confirmation from Manager on the device. GKI and custom kernel compatibility depends on the exact release and device. No physical-device flashing or carrier result is implied by the website checks.
