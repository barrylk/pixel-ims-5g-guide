import unittest

from tools.sync_firmware import (
    BETA_SOURCE, RELEASES, beta_metadata, merge_beta, parse, parse_beta,
    release_metadata, release_pages, stable_metadata, valid_previous_beta,
)

HASH = "deadbeef" + "a" * 56
GOOD = "https://dl.google.com/dl/android/aosp/oriole-sq3a.220705.003-factory-deadbeef.zip"
BETA_FILE = "cheetah_beta-dp21.261120.006-factory-deadbeef.zip"
BETA_URL = f"https://dl.google.com/developers/android/daifuku/images/factory/{BETA_FILE}"


def listing(url=GOOD, checksum=HASH, label="12.1.0 (SQ3A.220705.003, July 2022, JP)"):
    return (
        f'<table><tr><td>{label}</td><td><a href="{url}">Link</a></td>'
        f'<td>{checksum}</td></tr></table>'
    )


def beta_listing(url=BETA_URL, checksum=HASH, codename="cheetah", dialog="cheetah_factory_zip"):
    return (
        f'<table><tr id="{codename}"><td>Pixel 7 Pro</td><td>'
        f'<button data-modal-dialog-id="{dialog}">{BETA_FILE}</button>'
        f'<code>{checksum}</code></td></tr></table>'
        f'<a id="agree-button__cheetah_factory_zip" href="{url}">Download</a>'
    )


class FirmwareParserTests(unittest.TestCase):
    def test_parses_same_row_url_and_checksum(self):
        [item] = parse(listing())
        self.assertEqual(item["codename"], "oriole")
        self.assertEqual(item["build"], "SQ3A.220705.003")
        self.assertEqual(item["sha256"], HASH)
        self.assertIn("JP", item["variant"])
        self.assertEqual(item["android_version"], "12.1.0")
        self.assertEqual(item["release_date"], "2022-07")

    def test_stable_release_preserves_exact_date_and_published_qpr(self):
        self.assertEqual(stable_metadata("17.0.0 (CP4A.261205.008, Dec 7, 2026, QPR3)"), {
            "android_version": "17.0.0", "qpr": "3", "release_date": "2026-12-07",
        })
        self.assertEqual(stable_metadata("17.0.0 (CP4A.261205.008)"), {"android_version": "17.0.0"})

    def test_rejects_missing_or_conflicting_checksum(self):
        for checksum in ("", f'{HASH} {"b" * 64}'):
            self.assertEqual(parse(listing(checksum=checksum)), [])

    def test_rejects_cross_host_and_unsupported_model(self):
        for url in (GOOD.replace("dl.google.com", "example.com"), GOOD.replace("/oriole-", "/unknown-")):
            self.assertEqual(parse(listing(url=url)), [])

    def test_requires_checksum_and_build_to_match_listed_file(self):
        self.assertEqual(parse(listing(checksum="a" * 64)), [])
        self.assertEqual(parse(listing(label="SQ3A.220705.003.A1")), [])

    def test_maps_google_china_host_to_dl_google_and_keeps_build_suffix(self):
        url = GOOD.replace("dl.google.com", "googledownloads.cn").replace(".003-", ".003.a1-")
        [item] = parse(listing(url=url, label="SQ3A.220705.003.A1, Japan"))
        self.assertEqual(item["build"], "SQ3A.220705.003.A1")
        self.assertEqual(item["url"], url.replace("googledownloads.cn", "dl.google.com"))

    def test_no_table_returns_no_entries(self):
        self.assertEqual(parse("<html><body>Terms and conditions</body></html>"), [])

    def test_matches_pixel_7_pro_beta_row_to_its_google_dialog(self):
        [entry] = parse_beta(beta_listing(), BETA_SOURCE, "Android 18 Beta")
        self.assertEqual(entry["codename"], "cheetah")
        self.assertEqual(entry["build"], "DP21.261120.006")
        self.assertEqual(entry["url"], BETA_URL)
        self.assertEqual(entry["sha256"], HASH)
        self.assertEqual(entry["download_page"], f"{BETA_SOURCE}#cheetah")

    def test_rejects_beta_row_mismatches(self):
        for html in (
            beta_listing(codename="panther"),
            beta_listing(dialog="panther_factory_zip"),
            beta_listing(checksum="a" * 64),
            beta_listing(url=BETA_URL.replace("dl.google.com", "example.com")),
            beta_listing(url=BETA_URL.replace("/factory/", "/ota/")),
            beta_listing(url=BETA_URL.replace("cheetah_beta", "panther_beta")),
        ):
            self.assertEqual(parse_beta(html, BETA_SOURCE, "Android 18 Beta"), [])

    def test_discovery_accepts_later_releases_and_quarterly_pages(self):
        html = """
            <a href="/about/versions/19/get?hl=en">Android 19</a>
            <a href="/about/versions/18/qpr2/download#table">QPR2 downloads</a>
            <a href="/about/versions/18/qpr2/download-ota">OTA</a>
            <a href="https://example.com/about/versions/19/download">Unofficial</a>
        """
        self.assertEqual(release_pages(html, RELEASES), {
            f"{RELEASES}/19/get", f"{RELEASES}/18/qpr2/download",
        })

    def test_beta_details_match_published_build_and_prefer_release_notes(self):
        def metadata(heading, build, published):
            return (
                f"<h3>{heading}</h3><table><tr><td>Release date</td><td>{published}</td></tr>"
                f"<tr><td>Builds</td><td>{build}</td></tr></table>"
            )

        notes = release_metadata(
            metadata("Beta 9", "CP31.260623.012", "August 17, 2026")
            + metadata("Beta 8", "CP31.260623.010", "July 31, 2026")
        )
        factory = release_metadata(metadata("Factory Images", "CP21.260330.011", "June 1, 2026"))
        self.assertEqual(beta_metadata("CP31.260623.012", factory, notes), {
            "release_date": "2026-08-17", "beta_version": "9",
        })
        self.assertEqual(beta_metadata("CP21.260330.011.A1", factory, notes), {"release_date": "2026-06-01"})
        self.assertEqual(beta_metadata("CP31.260623.999", factory, notes), {})

    def test_new_google_listed_pixel_can_download_firmware(self):
        html = beta_listing().replace("cheetah", "futurepixel").replace("Pixel 7 Pro", "Pixel 12 Pro")
        [entry] = parse_beta(html, BETA_SOURCE, "Android 18 Beta")
        self.assertEqual(entry["device_name"], "Pixel 12 Pro")
        self.assertTrue(valid_previous_beta(entry))
        self.assertEqual(parse_beta(html.replace("Pixel 12 Pro", "Unknown device"), BETA_SOURCE, "Android 18 Beta"), [])

    def test_rollover_keeps_reachable_old_build_and_drops_removed_zip(self):
        [old] = parse_beta(beta_listing(), BETA_SOURCE, "Android 18 Beta")
        [new] = parse_beta(beta_listing().replace("261120.006", "261204.001"), BETA_SOURCE, "Android 18 Beta")
        current, previous = {new["url"]: new}, {old["url"]: old}
        self.assertEqual(merge_beta(current, previous, lambda batch: [True for _ in batch]), [new, old])
        self.assertEqual(merge_beta(current, previous, lambda batch: [True, False]), [new])
        with self.assertRaises(RuntimeError):
            merge_beta(current, previous, lambda batch: [False, True])


if __name__ == "__main__":
    unittest.main()
