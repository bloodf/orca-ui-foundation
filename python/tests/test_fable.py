"""Regression tests for the 2026-12-13 review (FND-xxx; each failed before its fix)."""

import os
import shutil
import sys
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import filmatch as fm  # noqa: E402
import projectsync  # noqa: E402


class GradedNylon(unittest.TestCase):
    """FND-001: a nylon grade is its nylon, never no family (an empty id turns into Generic PLA)."""

    CASES = {"PA6": "PA", "PA12": "PA", "PA612": "PA", "PA66": "PA", "PA11": "PA", "PA12-CF": "PA-CF",
             "PA6-CF": "PA-CF", "PA6-GF": "PA", "PAHT-CF": "PA-CF", "PAHT": "PA", "pa6 cf": "PA",
             "PPA6-CF": "PPA-CF", "PA-CF": "PA-CF", "PLA": "PLA", "PETG": "PETG"}

    def test_generic_family(self):
        for material, family in self.CASES.items():
            self.assertEqual(fm.generic_family(material), family, material)

    def test_generic_filament_id(self):
        for material, family in self.CASES.items():
            self.assertEqual(fm.generic_filament_id(material), fm.GENERIC_IDS[family], material)

    def test_projectsync_generic_preset(self):
        self.assertEqual(projectsync.generic_preset("PA6-CF"), "Generic PA-CF")
        self.assertEqual(projectsync.generic_preset("PA12", ["Generic PA @System"]), "Generic PA @System")

    def test_unknown_material_has_no_family(self):
        for material in ("PVB", "PPS-CF", "PEEK", ""):
            self.assertIsNone(fm.generic_family(material), material)
            self.assertEqual(fm.generic_filament_id(material), "", material)


def tempdir(test):
    path = tempfile.mkdtemp()
    test.addCleanup(shutil.rmtree, path, True)
    return path


class RefusedFolderLeavesNothing(unittest.TestCase):
    """FND-012: a folder OrcaSlicer refuses ("does not exist") keeps nothing this call created."""

    def test_a_missing_folder_is_removed_again(self):
        root = tempdir(self)
        os.makedirs(os.path.join(root, "user", "123"))
        calls = []

        def reload(bundle):   # the first folder (default, not there before) is refused, the account's takes it
            calls.append(bundle)
            if len(calls) == 1:
                _refuse()
        self.assertEqual(fm.install_bundle(root, ["default", "123"], "b", "B", "1", {"a.json": {}}, reload), "123")
        self.assertFalse(os.path.exists(os.path.join(root, "user", "default")))
        self.assertTrue(os.path.exists(os.path.join(root, "user", "123", "_local", "b", "filament", "a.json")))

    def test_an_existing_folder_keeps_only_its_lock(self):
        root = tempdir(self)
        os.makedirs(os.path.join(root, "user", "999", "filament"))
        with self.assertRaises(RuntimeError):
            fm.install_bundle(root, ["999"], "b", "B", "1", {"a.json": {}}, lambda b: _refuse())
        # The lock stays: another window may be waiting on it. No empty bundle folder is left for OrcaSlicer to list.
        self.assertEqual(sorted(os.listdir(os.path.join(root, "user", "999"))), [".b.install.lock", "filament"])


def _refuse():
    raise RuntimeError("bundle folder does not exist for this user")


class OfdRedirects(unittest.TestCase):
    """FND-010: the OFD fetch never follows a redirect (to another host, plain http or the LAN)."""

    def test_a_redirect_is_refused_not_followed(self):
        handler = fm._NoRedirect()
        request = urllib.request.Request(fm.OFD_BASE + fm.OFD_INDEX)
        with self.assertRaises(urllib.error.HTTPError) as caught:
            handler.http_error_302(request, None, 302, "Found", {"location": "http://192.0.2.10/index.json"})
        self.assertEqual(caught.exception.code, 302)

    def test_the_fetch_uses_the_no_redirect_opener(self):
        self.assertTrue(any(isinstance(h, fm._NoRedirect) for h in fm._OFD_OPENER.handlers))
        self.assertFalse(any(type(h) is urllib.request.HTTPRedirectHandler for h in fm._OFD_OPENER.handlers))


class OfdOfflineReadersDoNotWait(unittest.TestCase):
    """FND-011: a fetch in progress does not block a reader that only wants the kept index."""

    def test_offline_read_returns_while_a_fetch_blocks(self):
        folder = tempdir(self)
        with open(os.path.join(HERE, "fixtures", "ofd_index.json"), "rb") as f:
            body = f.read()
        fm.ofd_index(folder, get=lambda url, headers: (200, body, {}), now=1000)
        started, release = threading.Event(), threading.Event()

        def slow(url, headers):
            started.set()
            release.wait(10)
            return 200, body, {}
        fetcher = threading.Thread(target=fm.ofd_index, args=(folder,), kwargs={"force": True, "get": slow, "now": 2000})
        fetcher.start()
        self.addCleanup(fetcher.join, 10)
        self.addCleanup(release.set)
        self.assertTrue(started.wait(10))
        got = []
        reader = threading.Thread(target=lambda: got.append(fm.ofd_index(folder, offline=True, now=2000)))
        reader.start()
        reader.join(2)
        self.assertTrue(got and got[0]["profiles"], "the offline reader waited for the fetch")


class KobraReview(unittest.TestCase):
    """KBR-024 (Kobra Control review): an empty printer hint, and a matches file written without fsync."""

    NAMES = ["Generic PLA @Other Printer", "Generic PLA", "Generic PLA @Snapmaker U1"]

    def test_an_empty_printer_hint_favours_no_printer(self):
        for hint in ("", None, "  "):
            ranked = fm.rank_filament_presets(self.NAMES, {"type": "PLA"}, printer_hint=hint)
            scores = {r["name"]: r["score"] for r in ranked}
            self.assertEqual(len(set(scores.values())), 1, (hint, scores))
            self.assertFalse(any(c in ("printer", "other_printer") for r in ranked for c, _ in r["reasons"]), hint)
        ranked = fm.rank_filament_presets(self.NAMES, {"type": "PLA"}, printer_hint="U1")
        self.assertEqual(ranked[0]["name"], "Generic PLA @Snapmaker U1")

    def test_remember_syncs_before_replacing(self):
        path = os.path.join(tempdir(self), "matches.json")
        calls = []
        real_fsync, real_replace = os.fsync, fm._replace
        with mock.patch.object(fm.os, "fsync", side_effect=lambda fd: (calls.append("fsync"), real_fsync(fd))[1]), \
                mock.patch.object(fm, "_replace", side_effect=lambda a, b: (calls.append("replace"), real_replace(a, b))[1]):
            fm.remember(path, {"spool:1": "Generic PLA"}, "U1")
        self.assertEqual(calls[:2], ["fsync", "replace"])


if __name__ == "__main__":
    unittest.main()
