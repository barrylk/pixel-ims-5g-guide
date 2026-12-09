import unittest
from tools.sync_firmware import parse

HASH = "a" * 64
GOOD = "https://dl.google.com/dl/android/aosp/oriole-sq3a.220705.003-factory-deadbeef.zip"

class FirmwareParserTests(unittest.TestCase):
    def test_parses_same_row_url_and_checksum(self):
        html = f'<table><tr><td><a href="{GOOD}">Download</a></td><td>SHA-256 {HASH}</td></tr></table>'
        items = parse(html)
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["codename"], "oriole")
        self.assertEqual(items[0]["build"], "SQ3A.220705.003")
        self.assertEqual(items[0]["sha256"], HASH)

    def test_rejects_missing_checksum(self):
        self.assertEqual(parse(f'<table><tr><a href="{GOOD}">Download</a></tr></table>'), [])

    def test_rejects_cross_host_and_unsupported_model(self):
        for link in [
            GOOD.replace("dl.google.com", "example.com"),
            GOOD.replace("/oriole-", "/unknown-"),
        ]:
            html = f'<table><tr><td><a href="{link}">download</a></td><td>SHA-256 {HASH}</td></tr></table>'
            self.assertEqual(parse(html), [])

    def test_rejects_multiple_distinct_hashes_in_row(self):
        html = f'<table><tr><td><a href="{GOOD}">download</a></td><td>{HASH} {"b"*64}</td></tr></table>'
        self.assertEqual(parse(html), [])

    def test_no_table_returns_no_entries(self):
        self.assertEqual(parse("<html><body>Terms and conditions</body></html>"), [])

if __name__ == "__main__":
    unittest.main()
