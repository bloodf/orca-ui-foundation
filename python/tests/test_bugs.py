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


if __name__ == "__main__":
    unittest.main()
