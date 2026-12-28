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


class XrevMatchingBugs(unittest.TestCase):
    """Outside review 2026-12: polymers that share a prefix are other materials, not variants."""

    def test_type_score_needs_the_same_polymer(self):
        for candidate, material in (("PE", "PETG"), ("PC", "PCTG"), ("PP", "PPA-CF"), ("PETG", "PE"), ("", ""), ("PLA", ""),
                                    ("PPA-GF", "PPA-CF")):   # another filler: since 5.19.8
            self.assertEqual(fm.type_score(candidate, material), -1, (candidate, material))
        for candidate, material in (("PLA-CF", "PLA"), ("PLA", "PLA Glow"), ("PA", "PA12-CF"), ("PETG", "PET")):
            self.assertEqual(fm.type_score(candidate, material), 1, (candidate, material))
        self.assertEqual(fm.type_score("PLA", "pla+"), 6)
        self.assertEqual(fm.type_score("PA", "Nylon"), 6)
        self.assertEqual(fm.type_score("PLA", "PLA Matte"), 6)   # Spoolman's spelling, an alias of PLA

    def test_words_before_the_polymer_are_aliases(self):
        """spooler#237: "HT-PLA" and "High Speed PETG" fitted no preset (OrcaSlicer's HT-PLA presets have the type PLA)."""
        for candidate, material in (("PLA", "HT-PLA"), ("PLA", "ht pla"), ("PLA", "High Speed PLA"),
                                    ("PETG", "High Speed PETG"), ("PETG", "HIGH-SPEED PETG")):
            self.assertEqual(fm.type_score(candidate, material), 6, (candidate, material))
        for candidate, material in (("PETG", "HT-PLA"), ("PLA-CF", "HT-PLA"), ("PLA", "High Speed PETG"),
                                    ("PLA High Speed", "High Speed PETG"), ("PETG", "High Speed PLA"), ("PE", "High Speed PETG")):
            self.assertLess(fm.type_score(candidate, material), 6, (candidate, material))
        self.assertEqual(fm.type_score("PETG", "HT-PLA"), -1)
        self.assertEqual(fm.type_score("PLA", "High Speed PETG"), -1)
        u1 = "Snapmaker U1 (0.4 nozzle)"

        def preset(name, vendor, ftype, printers=()):
            return {"name": name, "vendor": vendor, "type": ftype, "printers": list(printers)}
        parents = [preset("Generic PLA @System", "Generic", "PLA"), preset("Generic PLA High Speed @System", "Generic", "PLA"),
                   preset("Generic PETG @System", "Generic", "PETG"), preset("Generic PETG HF @System", "Generic", "PETG"),
                   preset("Polymaker PLA @Snapmaker U1", "Polymaker", "PLA", [u1]),
                   preset("Polymaker PLA Pro @Snapmaker U1", "Polymaker", "PLA", [u1]),
                   preset("Polymaker HT-PLA @Snapmaker U1", "Polymaker", "PLA", [u1]),
                   preset("Polymaker HT-PLA-GF @Snapmaker U1", "Polymaker", "PLA", [u1]),
                   preset("Polymaker PETG @Snapmaker U1", "Polymaker", "PETG", [u1])]
        for name in ("HT-PLA Black", "HT-PLA Pro Black"):
            self.assertEqual(fm.best_parent({"name": name, "material": "HT-PLA", "vendor": {"name": "Polymaker"}}, u1, parents),
                             "Polymaker HT-PLA @Snapmaker U1", name)
        self.assertEqual(fm.best_parent({"name": "Grey", "material": "High Speed PETG", "vendor": {"name": "Elegoo"}}, u1, parents),
                         "Generic PETG @System")
        self.assertEqual(fm.best_parent({"name": "White", "material": "High Speed PLA"}, u1, parents),
                         "Generic PLA High Speed @System")
        # Unrelated materials keep their own parents.
        self.assertEqual(fm.best_parent({"name": "Black", "material": "PLA", "vendor": {"name": "Polymaker"}}, u1, parents),
                         "Polymaker PLA @Snapmaker U1")
        self.assertEqual(fm.best_parent({"name": "Black", "material": "PETG", "vendor": {"name": "Polymaker"}}, u1, parents),
                         "Polymaker PETG @Snapmaker U1")
        self.assertEqual(fm.best_parent({"name": "Black", "material": "PE"}, u1, parents), "")

    def test_parents_and_ofd_of_another_polymer_are_not_offered(self):
        parents = [{"name": "Generic PETG @System", "vendor": "Generic", "type": "PETG", "printers": []}]
        self.assertEqual(fm.best_parent({"material": "PE"}, "P1", parents), "")
        ofd = [{"brand": "eSUN", "material": "PCTG", "filament": "x", "profile_name": "eSUN PCTG (OFD)", "id": "1",
                "path": "a.json", "inherits": "Generic PCTG @System"}]
        self.assertEqual(fm.rank_ofd(ofd, "eSUN", "PC"), [])

    def test_preset_material_filter_needs_the_whole_polymer(self):
        for ftype, preset in (("PE", "Generic PETG @U1"), ("PC", "Generic PCTG @U1"), ("PP", "Generic PPA-CF @U1"),
                              ("PA", "Pastel PLA @U1")):
            self.assertEqual(fm.pick_filament_preset([preset], {"type": ftype}), "", (ftype, preset))
        for ftype, preset in (("PLA", "Generic PLA-CF @U1"), ("PLA", "Generic PLA+ @U1"), ("PA", "Generic PA12 @U1")):
            self.assertEqual(fm.pick_filament_preset([preset], {"type": ftype}), preset, (ftype, preset))

    def test_a_type_with_a_space_matches_its_own_preset(self):
        ranked = fm.rank_filament_presets(["Generic PLA @U1", "Generic PLA Matte @U1"], {"type": "PLA Matte"})
        self.assertEqual(ranked[0]["name"], "Generic PLA Matte @U1")
        self.assertIn(["material", "PLA MATTE"], ranked[0]["reasons"])
        silk = fm.rank_filament_presets(["Generic PLA @U1", "Generic PLA Silk @U1", "Generic PLA Matte @U1"], {"type": "PLA Silk"})
        self.assertEqual(silk[0]["name"], "Generic PLA Silk @U1")


class SyncSummaryBugs(unittest.TestCase):
    """Nothing changed but something is left to do: the line says what, not that the project already matches."""

    def test_nothing_done_with_notes_says_the_notes_only(self):
        import projectsync as ps
        for lang in ps.TEXT:
            words = ps.TEXT[lang]
            for problems in ([["add_slots", 2]], [["colour_by_hand", None]], [["add_slots", 2], ["colour_by_hand", None]]):
                result = ps.summary([], problems, lang)
                self.assertNotIn(words["same"], result["text"], (lang, problems))
                self.assertEqual(result["text"], " ".join(ps.problem_text(p, lang) for p in problems))
                self.assertEqual(result["severity"], "warn")
            failed = ps.summary([], [["slot_failed", 3]], lang)
            self.assertEqual((failed["text"], failed["severity"]), (words["slot_failed"].format(value="3"), "error"))
            self.assertEqual(ps.summary([], [], lang)["text"], words["same"])   # nothing to do at all: it matches


class FilledMaterialBugs(unittest.TestCase):
    """5.19.6 regression: a filled spool (PET-CF) took a plain preset (PETG) over its own filled ones. Spooler's parity
    fixture (2054 recorded best_parent picks) is the oracle for best_parent; these are the cases it is built on."""

    def test_type_score_of_filled_materials(self):
        for candidate, material in (("PETG", "PET-CF"), ("PETG-CF", "PET-CF"), ("PE", "PET-CF"), ("PA-GF", "PA-CF"),
                                    ("PC", "PCTG-CF"), ("PE", "PET")):
            self.assertEqual(fm.type_score(candidate, material), -1, (candidate, material))
        for candidate, material in (("PETG", "PET"), ("PLA-CF", "PLA"), ("PLA", "PLA-CF"), ("PET", "PET-CF")):
            self.assertEqual(fm.type_score(candidate, material), 1, (candidate, material))
        for material in ("PET-CF", "PA-CF", "PLA-CF", "PETG-CF", "PC-CF"):
            self.assertEqual(fm.type_score(material, material.lower()), 6)
        self.assertEqual(fm.fillers("PA6 cf"), {"CF"})
        self.assertEqual(fm.fillers("PLA"), set())

    def test_best_parent_keeps_the_filler(self):
        def parent(name, vendor, ftype, printers=()):
            return {"name": name, "vendor": vendor, "type": ftype, "printers": list(printers)}
        u1 = "Snapmaker U1 (0.4 nozzle)"
        for material, plain in (("PET-CF", "PETG"), ("PA-CF", "PA"), ("PLA-CF", "PLA"), ("PETG-CF", "PETG"), ("PC-CF", "PC")):
            parents = [parent("Generic %s @U1" % plain, "Generic", plain, [u1]), parent("eSUN %s @System" % plain, "eSUN", plain),
                       parent("Generic %s @U1" % material, "Generic", material, [u1])]
            for vendor in (None, "eSUN", "Generic"):
                filament = {"name": "", "material": material, "vendor": {"name": vendor} if vendor else None}
                self.assertEqual(fm.best_parent(filament, u1, parents), "Generic %s @U1" % material, (material, vendor))
        # The regression itself: an exact PET-CF of another vendor over Generic PETG made for this printer.
        parents = [parent("Generic PETG @U1", "Generic", "PETG", [u1]), parent("Bambu PET-CF @System", "Bambu Lab", "PET-CF")]
        self.assertEqual(fm.best_parent({"material": "PET-CF"}, u1, parents), "Bambu PET-CF @System")

    def test_a_toolhead_filler_outranks_vendor_and_printer(self):
        for ftype, vendor, filled, plain in (("PA-CF", "Bambu", "Generic PA-CF", "Bambu PA @U1"),
                                             ("PETG-CF", "Bambu", "Generic PETG-CF @Other", "Bambu PETG HF @U1"),
                                             ("PLA-CF", "eSUN", "Generic PLA-CF", "eSUN PLA+ @U1"),
                                             ("PC-CF", "Bambu", "Generic PC-CF", "Bambu PC @U1"),
                                             ("PET-CF", "Bambu", "Fiberon PET-CF", "Bambu PETG @U1")):
            ranked = fm.rank_filament_presets([plain, filled], {"type": ftype, "vendor": vendor})
            self.assertEqual([r["name"] for r in ranked][0], filled, ftype)
            self.assertEqual(fm.pick_filament_preset([plain], {"type": ftype, "vendor": vendor}),
                             plain if ftype != "PET-CF" else "", ftype)   # nothing filled: the plain one still serves
        self.assertEqual(fm.pick_filament_preset(["Generic PLA @U1"], {"type": "PLA"}), "Generic PLA @U1")


class Xrev2FillerBugs(unittest.TestCase):
    """Outside review round 2 (5.19.8)."""

    def test_same_polymer_same_filler_is_a_variant(self):
        for candidate, material in (("PA-CF", "PA6-CF"), ("PA-CF", "PA12-CF"), ("PA-GF", "PA6-GF"), ("PA6-CF", "PA-CF"),
                                    ("PA-CF", "PA6 CF")):
            self.assertEqual(fm.type_score(candidate, material), 1, (candidate, material))
        for candidate, material in (("PA-GF", "PA6-CF"), ("PETG-CF", "PET-CF"), ("PPA-CF", "PA-CF"), ("PE", "PETG")):
            self.assertEqual(fm.type_score(candidate, material), -1, (candidate, material))
        parents = [{"name": "Generic PA @System", "vendor": "Generic", "type": "PA", "printers": []},
                   {"name": "Generic PA-CF @System", "vendor": "Generic", "type": "PA-CF", "printers": []}]
        for material in ("PA6-CF", "PA12-CF"):
            filament = {"name": "Fiberon " + material, "material": material, "vendor": {"name": "Polymaker"}}
            self.assertEqual(fm.best_parent(filament, "U1", parents), "Generic PA-CF @System", material)
        ofd = [{"brand": "eSUN", "material": "PA-CF", "filament": "x", "profile_name": "eSUN PA-CF (OFD)", "id": "1",
                "path": "a.json", "inherits": "Generic PA-CF @System"}]
        self.assertEqual([r["name"] for r in fm.rank_ofd(ofd, "eSUN", "PA6-CF")], ["eSUN PA-CF (OFD)"])

    def test_a_parent_without_the_spools_filler_ranks_below_a_filled_one(self):
        parents = [{"name": "Bambu PA @U1", "vendor": "Bambu Lab", "type": "PA", "printers": ["U1"]},
                   {"name": "Generic PA-CF @System", "vendor": "Generic", "type": "PA-CF", "printers": []}]
        filament = {"name": "PA-CF", "material": "PA-CF", "vendor": {"name": "Bambu Lab"}}
        ranked = fm.rank_parents(filament, "U1", parents)
        self.assertEqual([r["name"] for r in ranked], ["Generic PA-CF @System", "Bambu PA @U1"])
        self.assertIn(["no_filler", "CF"], ranked[1]["reasons"])
        self.assertEqual(fm.best_parent(filament, "U1", parents[:1]), "Bambu PA @U1")   # nothing filled: the plain one
        # A filled preset whose filament_type is the plain polymer (OrcaSlicer's "Snapmaker PA-CF @U1" is type PA).
        named = {"name": "Snapmaker PA-CF @U1", "vendor": "Generic", "type": "PA", "printers": ["U1"]}
        self.assertEqual(fm.best_parent({"material": "PA6-CF"}, "U1", [named, parents[0]]), "Snapmaker PA-CF @U1")


class LegacyPresenceOrderBugs(unittest.TestCase):
    """5.20.0: a presence file left by an earlier OrcaSlicer run (another pid) read as "other_process" however old or
    stopped it was, so a long-gone Spooler looked like it ran in another window."""

    def test_only_a_fresh_active_file_of_another_pid_is_another_window(self):
        import mesh
        now = 10_000_000.0
        doc = {"schema": mesh.LEGACY_SCHEMA, "version": 1, "plugin": "spooler", "session": "s", "pid": 1, "ts": now,
               "state": "active"}
        cases = [({"ts": now - 30 * 86400, "state": "stopped"}, "stopped"), ({"state": "stopped"}, "stopped"),
                 ({"ts": now - 30 * 86400}, "stale"), ({"ts": now + 3600}, "stale"), ({"state": "x"}, "incompatible"),
                 ({}, "other_process"), ({"pid": 2}, "running")]
        for change, want in cases:
            self.assertEqual(mesh.legacy_state({**doc, **change}, "spooler", now, 2), want, change)


    def test_an_old_file_is_an_absent_companion(self):
        import mesh
        sys.modules.pop(mesh.REGISTRY, None)
        self.addCleanup(sys.modules.pop, mesh.REGISTRY, None)
        root = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, root, True)
        os.makedirs(os.path.join(root, "spooler"))
        now = 10_000_000.0
        doc = {"schema": mesh.LEGACY_SCHEMA, "version": 1, "plugin": "spooler", "session": "s", "pid": 1, "ts": now,
               "state": "active"}
        m = mesh.Mesh("print_calculator", "Print Calculator", "1", root=root, clock=lambda: now, pid_of_process=2)
        for change, want in (({"ts": now - 30 * 86400, "state": "stopped"}, "absent"), ({"ts": now - 600}, "absent"),
                             ({}, "other_process"), ({"pid": 2}, "running")):
            with open(os.path.join(root, "spooler", "presence.json"), "w") as f:
                json.dump({**doc, **change}, f)
            self.assertEqual(m.companions(["spooler"])[0]["state"], want, change)


class MatchesStoreRound3(unittest.TestCase):
    """Review round 3: remember() never writes over a matches file it couldn't read; a damaged one is kept aside;
    a refused replace (Windows) is tried again."""

    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.dir, True)
        self.path = os.path.join(self.dir, "matches.json")
        fm.remember(self.path, {"spool:1": "Kept"}, now=1)
        with open(self.path, "rb") as f:
            self.before = f.read()

    def test_an_unreadable_file_is_not_replaced(self):
        real = open

        def deny(path, *a, **k):
            if path == self.path:
                raise PermissionError(13, "denied")
            return real(path, *a, **k)
        with mock.patch("builtins.open", deny), self.assertRaises(OSError):
            fm.remember(self.path, {"spool:2": "New"})
        with open(self.path, "rb") as f:
            self.assertEqual(f.read(), self.before)
        self.assertEqual(fm.load_matches(self.path)["entries"]["spool:1"]["default"], "Kept")

    def test_a_damaged_file_is_kept_aside(self):
        with open(self.path, "w") as f:
            f.write("{broken")
        fm.remember(self.path, {"spool:2": "New"})
        with open(self.path + ".bad") as f:
            self.assertEqual(f.read(), "{broken")
        self.assertEqual(list(fm.load_matches(self.path)["entries"]), ["spool:2"])

    def test_a_newer_version_is_not_replaced(self):
        with open(self.path, "w") as f:
            json.dump({"version": 99, "entries": {"x": {}}}, f)
        with self.assertRaises(OSError):
            fm.remember(self.path, {"spool:2": "New"})
        with open(self.path) as f:
            self.assertEqual(json.load(f)["version"], 99)

    def test_a_refused_replace_is_tried_again(self):
        real, calls = os.replace, []

        def flaky(src, dst):
            calls.append(dst)
            if len(calls) == 1:
                raise PermissionError(13, "in use")
            return real(src, dst)
        with mock.patch.object(fm.os, "replace", flaky), mock.patch.object(fm.os, "name", "nt"), mock.patch.object(fm.time, "sleep"):
            fm.remember(self.path, {"spool:2": "New"})
        self.assertEqual(len(calls), 2)
        self.assertEqual(fm.load_matches(self.path)["entries"]["spool:2"]["default"], "New")


if __name__ == "__main__":
    unittest.main()
