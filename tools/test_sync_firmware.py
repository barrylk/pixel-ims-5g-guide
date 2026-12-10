import unittest

from tools.sync_firmware import BETA_SOURCE, parse, parse_beta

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

    def test_rejects_missing_or_conflicting_checksum(self):
        for checksum in ("", f'{HASH} {"b" * 64}'):
            self.assertEqual(parse(listing(checksum=checksum)), [])

    def test_rejects_cross_host_and_unsupported_model(self):
        for url in (GOOD.replace("dl.google.com", "example.com"), GOOD.replace("/oriole-", "/unknown-")):
            self.assertEqual(parse(listing(url=url)), [])

    def test_requires_checksum_and_build_to_match_listed_file(self):
        self.assertEqual(parse(listing(checksum="a" * 64)), [])
        self.assertEqual(parse(listing(label="SQ3A.220705.003.A1")), [])

    def test_keeps_google_china_host_and_build_suffix(self):
        url = GOOD.replace("dl.google.com", "googledownloads.cn").replace(".003-", ".003.a1-")
        [item] = parse(listing(url=url, label="SQ3A.220705.003.A1, Japan"))
        self.assertEqual(item["build"], "SQ3A.220705.003.A1")
        self.assertEqual(item["url"], url)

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


if __name__ == "__main__":
    unittest.main()
