"""Regression tests for bugs found in the 2026-12 review (each failed before its fix)."""

import io
import json
import os
import shutil
import sys
import tempfile
import unittest
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import filmatch as fm  # noqa: E402
import pagehost  # noqa: E402


class FakeHandler:
    def __init__(self, body, ctype="application/json"):
        self.headers = {"Content-Type": ctype, "Content-Length": str(len(body))}
        self.rfile = io.BytesIO(body)


class PageHostBugs(unittest.TestCase):
    def test_deeply_nested_json_is_a_bad_body_not_a_crash(self):
        # Python before 3.15 raises RecursionError (not a ValueError) for valid JSON nested this deep.
        body = b"[" * 100000 + b"]" * 100000
        parsed = pagehost.PageHost._body(FakeHandler(body))   # raised before the fix (Python < 3.15)
        self.assertTrue(parsed is None or isinstance(parsed, list))


class OfdIndexBugs(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()
        with open(os.path.join(HERE, "fixtures", "ofd_index.json"), "rb") as f:
            self.body = f.read()
        self.calls = []

    def tearDown(self):
        shutil.rmtree(self.dir, ignore_errors=True)

    def get(self, url, headers):
        self.calls.append(url)
        return 200, self.body, {}

    def test_an_index_fetched_in_the_future_is_fetched_again(self):
        # A clock that ran ahead when the index was fetched must not pin it until that time comes.
        fm.ofd_index(self.dir, now=100 * fm.OFD_TTL, get=self.get)
        later = fm.ofd_index(self.dir, now=1000, get=self.get)
        self.assertEqual(len(self.calls), 2)
        self.assertEqual((later["fetched"], later["stale"]), (1000, False))

    def test_a_future_index_that_cannot_be_fetched_reads_stale(self):
        fm.ofd_index(self.dir, now=100 * fm.OFD_TTL, get=self.get)
        offline = fm.ofd_index(self.dir, now=1000, offline=True)
        self.assertTrue(offline["stale"])


class UserFoldersBugs(unittest.TestCase):
    def test_a_preset_on_another_windows_drive_is_skipped(self):
        # ntpath.relpath raises ValueError for paths on different drives (C:\ vs D:\).
        root = tempfile.mkdtemp()
        try:
            os.makedirs(os.path.join(root, "user", "123"))
            with mock.patch.object(fm.os.path, "relpath", side_effect=ValueError("path is on mount 'D:'")):
                self.assertEqual(fm.user_folders(root, ["D:\\presets\\x.json"]), ["123", "default"])
        finally:
            shutil.rmtree(root, ignore_errors=True)


class NonceBugs(unittest.TestCase):
    NAME = 'Printer <script>alert(1)</script> "x" & <SCRIPT'

    @staticmethod
    def json_for_html(data):   # as Kobra Control and U1 Control embed their boot data
        return json.dumps(data).replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")

    @staticmethod
    def scripts(page):
        """[(attrs, text)] of the page's script elements, as an HTML parser reads them."""
        from html.parser import HTMLParser
        out = []

        class P(HTMLParser):
            def handle_starttag(self, tag, attrs):
                if tag == "script":
                    out.append([dict(attrs), ""])

            def handle_data(self, data):
                if out and self.lasttag == "script":
                    out[-1][1] += data
        P().feed(page)
        return out

    def page(self, boot):
        return ('<!doctype html><script type="application/json" id="boot">%s</script>'
                '<script type="module">const s = "<script";</script><p>x</p>' % boot)

    def test_only_real_script_tags_get_the_nonce(self):
        for boot in (self.json_for_html({"printer": self.NAME}), json.dumps({"printer": "a <script b"})):
            html, csp = pagehost.page_with_nonce(self.page(boot))
            nonce = csp.split("'nonce-")[1].split("'")[0]
            found = self.scripts(html)
            self.assertEqual([a.get("nonce") for a, _ in found], [nonce, nonce])
            self.assertEqual(found[0][1], boot)                        # the boot JSON untouched
            self.assertEqual(found[1][1], 'const s = "<script";')      # and the script's own text
        self.assertEqual(json.loads(self.scripts(pagehost.page_with_nonce(self.page(
            self.json_for_html({"printer": self.NAME})))[0])[0][1])["printer"], self.NAME)

    def test_upper_case_and_attribute_spellings(self):
        html, csp = pagehost.page_with_nonce('<SCRIPT src="x"></SCRIPT><script\ttype="module">1</script >')
        nonce = csp.split("'nonce-")[1].split("'")[0]
        self.assertEqual(html.count('nonce="%s"' % nonce), 2)


if __name__ == "__main__":
    unittest.main()
