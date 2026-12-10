import unittest

from tools.sync_firmware import parse

HASH = "deadbeef" + "a" * 56
GOOD = "https://dl.google.com/dl/android/aosp/oriole-sq3a.220705.003-factory-deadbeef.zip"


def listing(url=GOOD, checksum=HASH, label="12.1.0 (SQ3A.220705.003, July 2022, JP)"):
    return (
        f'<table><tr><td>{label}</td><td><a href="{url}">Link</a></td>'
        f'<td>{checksum}</td></tr></table>'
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


if __name__ == "__main__":
    unittest.main()
