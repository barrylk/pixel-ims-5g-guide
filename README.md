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

The [Google Developers regional factory-image listing](https://developers.google.cn/android/images?hl=en) exposes the download table and published SHA-256 values without an interactive prompt. The catalog preserves Google’s variant label and original URL. It validates the build against the row and factory filename, and checks the checksum prefix from the filename. It indexes published checksums without downloading the ZIPs. Compare a downloaded ZIP’s SHA-256 before using it.

The catalog reads Google’s [Android 18 beta factory-image listing](https://developer.android.com/about/versions/18/download) and the Android 17 beta, QPR1, and QPR3 listings while Google provides them. The selector shows the exact ZIP and checksum. For beta images, readers can review Google’s terms and acknowledge them in the guide before opening the direct Google-hosted ZIP link.

GitHub Pages uses GitHub Actions as its source. The workflow tests the parser, generates the catalog, and deploys the site and catalog as one artifact on pushes to main, once a day, or on demand. A failed extraction leaves the previous deployment in place.

The KernelSU Next LKM guidance references the KMI assets from v3.4.2 and needs confirmation from Manager on the device. GKI and custom kernel compatibility depends on the exact release and device. No physical-device flashing or carrier result is implied by the website checks.
