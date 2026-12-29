"""python3 -m unittest discover -s python/tests (part of npm run check)."""

import json
import os
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import filmatch as fm  # noqa: E402

U1 = "Snapmaker U1 (0.4 nozzle)"


class MaterialRanking(unittest.TestCase):
    def test_printer_is_not_material(self):
        rank = fm.rank_filament_presets
        head = {"type": "PLA", "vendor": "Maker", "sub_type": "Silk"}
        bad = "Generic PETG @U1 PLA 0.4"
        self.assertEqual(rank([bad], head), [])
        self.assertEqual(rank([bad, "Generic PLA @System"], head)[0]["name"], "Generic PLA @System")
        self.assertFalse(rank([{"name": "PLA", "type": "PETG"}], head))
        self.assertTrue(rank([{"name": "Custom", "filament_type": "PLA"}], head))
        reasons = rank(["PLA @U1 Maker Silk CF 0.4"], head)[0]["reasons"]
        self.assertEqual(reasons, [["material", "PLA"], ["printer", ""], ["nozzle", "0.4"]])
        for material in ("PA12", "PLA+", "PLA-CF"):
            self.assertIn(["material", material], rank([material], {"type": material})[0]["reasons"])

    def test_manual_alias_with_vendor_or_nozzle(self):
        for alias, generic, nozzle in (("HTPLA", 36, 21), ("HIGHSPEEDPLA", 36, 21), ("HIGHSPEEDPETG", 36, 21),
                                       ("HIGH-SPEEDPLA", 44, 29), ("High_SpeedPETG", 44, 29), ("High SpeedPLA", 44, 29)):
            head = {"type": alias}
            for name, score in ((f"Generic {alias} @U1 0.4", generic), (f"{alias} 0.4", nozzle)):
                with self.subTest(name=name), tempfile.TemporaryDirectory() as root:
                    self.assertEqual(fm.rank_filament_presets([name], head)[0]["score"], score)
                    path = os.path.join(root, "matches.json")
                    fm.remember(path, {"spool:1": name}, U1)
                    recalled = fm.recall([fm.load_matches(path)], ["spool:1"], U1)
                    self.assertEqual([n for n in recalled if fm.rank_filament_presets([n], head)], [name])
            self.assertFalse(fm.rank_filament_presets(["HIGH", "HIGH-SPEED", "X" + alias, alias + "2",
                                                       "ABS @" + alias,
                                                       {"name": alias, "filament_type": "ABS"}], head))

    def test_aliases(self):
        for alias, family in (("HTPLA", "PLA"), ("HIGHSPEEDPLA", "PLA"), ("HIGHSPEEDPETG", "PETG")):
            self.assertEqual(fm.type_score(family, alias), 6)
            ranked = fm.rank_filament_presets(["Generic " + family, alias], {"type": alias})
            self.assertEqual([r["name"] for r in ranked], [alias, "Generic " + family])


class ColourTest(unittest.TestCase):
    def test_norm_colour(self):
        self.assertEqual(fm.norm_colour("ff0000"), "#FF0000")
        self.assertEqual(fm.norm_colour("#00ff00AA"), "#00FF00")
        self.assertIsNone(fm.norm_colour("red"))
        self.assertIsNone(fm.norm_colour(None))

    def test_colour_distance(self):
        self.assertEqual(fm.colour_distance("#000000", "000000"), 0)
        self.assertEqual(fm.colour_distance(None, "#000000"), 765.0)
        self.assertAlmostEqual(fm.colour_distance("#000000", "#FFFFFF"), 764.83, places=2)
        self.assertLess(fm.colour_distance("#FF0000", "#EE1111"), fm.colour_distance("#FF0000", "#00FF00"))

    def test_ciede2000_non_finite_lab_is_unknown(self):
        nan, inf = float("nan"), float("inf")
        for bad in ((nan, 0, 0), (50, inf, 0), (50, 0, -inf)):
            for pair in ((bad, (50, 0, 0)), ((50, 0, 0), bad)):
                self.assertEqual(fm.ciede2000(*pair), fm.DELTA_E_UNKNOWN)
        self.assertGreater(fm.ciede2000((50, 0, 0), (50, 0, 0)) + 0, -1)
        self.assertEqual(fm.ciede2000((50, 0, 0), (50, 0, 0)), 0)

    def test_colour_diff(self):
        self.assertEqual(fm.colour_diff("#000000", "000000ff"), 0)
        self.assertAlmostEqual(fm.colour_diff("#000000", "#FFFFFF"), 441.67, places=2)
        self.assertIsNone(fm.colour_diff("", "#000000"))


class MaterialTest(unittest.TestCase):
    def test_generic_ids_match_orcas_library(self):
        """GENERIC_IDS against OrcaFilamentLibrary at the commit in fixtures/orca_generic_ids.json (made by
        python/generic_ids.py): a family missing from the library, or an id that differs, fails here."""
        with open(os.path.join(HERE, "fixtures", "orca_generic_ids.json"), encoding="utf-8") as f:
            pinned = json.load(f)
        self.assertEqual({k: pinned["ids"].get(k) for k in fm.GENERIC_IDS}, fm.GENERIC_IDS)
        self.assertTrue(set(fm.FILAMENT_FAMILIES.values()) <= set(fm.GENERIC_IDS))

    def test_generic_family(self):
        self.assertEqual(fm.generic_filament_id("PETG"), "OFYPdQJh")
        self.assertEqual(fm.generic_filament_id("pla matte"), "OFmY0l6t")
        self.assertEqual(fm.generic_family("PLA+"), "PLA")
        self.assertEqual(fm.generic_family("PETG HF"), "PETG")
        self.assertEqual(fm.generic_family("PLA-CF Matte"), "PLA-CF")
        self.assertEqual(fm.generic_family("NYLON"), "PA")
        self.assertIsNone(fm.generic_family("PETGX"))
        self.assertEqual(fm.generic_filament_id("WEIRD"), "")
        narrow = {"PLA": "PLA"}
        self.assertIsNone(fm.generic_family("NYLON", narrow))
        self.assertEqual(fm.generic_filament_id("PLA HS", narrow), "OFDSrzZ8")

    def test_material_base_and_key(self):
        self.assertEqual(fm.material_base("PLA-CF"), "PLA")
        self.assertEqual(fm.material_base(" petg+"), "PETG")
        self.assertEqual(fm.material_base(""), "")
        self.assertEqual(fm.material_key("pla+ silk"), "PLA+SILK")
        self.assertEqual(fm.MATERIAL_ALIASES[fm.material_key("Silk PLA")], "PLA")


class ParentTest(unittest.TestCase):
    PARENTS = [
        {"name": "Generic PLA @System", "vendor": "Generic", "type": "PLA", "printers": []},
        {"name": "Generic PLA @U1 0.4 nozzle", "vendor": "Generic", "type": "PLA", "printers": [U1]},
        {"name": "Generic PLA Silk @System", "vendor": "Generic", "type": "PLA", "printers": []},
        {"name": "Snapmaker PLA SnapSpeed @U1", "vendor": "Snapmaker", "type": "PLA", "printers": [U1]},
        {"name": "Generic PETG @System", "vendor": "Generic", "type": "PETG", "printers": []},
        {"name": "Generic PA @System", "vendor": "Generic", "type": "PA", "printers": []},
        {"name": "Other PLA @X1C", "vendor": "Other", "type": "PLA", "printers": ["Bambu Lab X1 Carbon"]},
    ]

    def pick(self, name, material, vendor, target=U1):
        return fm.best_parent({"name": name, "material": material, "vendor": {"name": vendor}}, target, self.PARENTS)

    def test_best_parent(self):
        self.assertEqual(self.pick("Yellow", "PLA", "3D Procer"), "Generic PLA @U1 0.4 nozzle")
        self.assertEqual(self.pick("SnapSpeed Yellow", "PLA", "Snapmaker"), "Snapmaker PLA SnapSpeed @U1")
        self.assertEqual(self.pick("Silk Gold", "Silk PLA", "eSUN", "Sovol SV06"), "Generic PLA Silk @System")
        self.assertEqual(self.pick("", "PETG+", "", "Sovol SV06"), "Generic PETG @System")
        self.assertEqual(self.pick("", "Nylon", "", "Sovol SV06"), "Generic PA @System")
        self.assertEqual(self.pick("", "ABS", ""), "")
        self.assertIsNone(fm.parent_score(self.PARENTS[-1], {"material": "PLA"}, U1))
        self.assertEqual(fm.type_score("PLA", "PLA+"), 6)
        self.assertEqual(fm.type_score("PLA-CF", "PLA"), 1)
        self.assertEqual(fm.type_score("PETG", "PLA"), -1)


class PickTest(unittest.TestCase):
    NAMES = ["Generic PLA @U1", "Generic PLA Silk @U1", "Polymaker PLA @U1", "Snapmaker PLA Matte @U1",
             "Snapmaker PLA SnapSpeed @U1", "Generic PLA-CF @U1", "Generic PLA @BBL X1C", "Generic PETG @U1"]

    def test_pick(self):
        pick, names = fm.pick_filament_preset, self.NAMES
        head = {"type": "PLA", "vendor": "Generic", "sub_type": "Basic"}
        self.assertEqual(pick(names, head), "Generic PLA @U1")
        self.assertEqual(pick(names, {**head, "sub_type": "Silk"}), "Generic PLA Silk @U1")
        self.assertEqual(pick(names, {**head, "type": "PLA-CF"}), "Generic PLA-CF @U1")
        self.assertEqual(pick(names, head, {"vendor": "Snapmaker", "type": "PLA", "sub_type": "SnapSpeed"}),
                         "Snapmaker PLA SnapSpeed @U1")
        self.assertEqual(pick(names, head, {"manufacturer": "Polymaker", "type": "PLA"}), "Polymaker PLA @U1")
        self.assertEqual(pick(names, {"type": "ABS"}), "")
        self.assertEqual(pick(names, head, printer_hint="BBL X1C"), "Generic PLA @BBL X1C")

    def test_overrides_preference_and_colour(self):
        pick, names = fm.pick_filament_preset, self.NAMES
        head = {"type": "PLA", "vendor": "Generic"}
        tag = {"vendor": "Polymaker", "type": "PLA", "sku": "S1", "uid": "AABB"}
        self.assertEqual(pick(names, head, tag, {"uid:aabb": "Generic PETG @U1", "SKU:S1": "Generic PLA Silk @U1"}),
                         "Generic PETG @U1")
        self.assertEqual(pick(names, head, tag, {"polymaker|pla|": "Snapmaker PLA Matte @U1"}), "Snapmaker PLA Matte @U1")
        self.assertEqual(pick(names, head, tag, {"SKU:S1": "Missing"}), "Polymaker PLA @U1")
        self.assertEqual(pick(names, head, preference=lambda n, h, t: "Generic PETG @U1"), "Generic PETG @U1")
        twins = ["Generic PLA Red @U1", "Generic PLA Blu @U1"]
        colours = {"Generic PLA Red @U1": "#FF0000", "Generic PLA Blu @U1": "#0000FF"}
        self.assertEqual(pick(twins, {**head, "colour": "#0011EE"}, colours=colours), "Generic PLA Blu @U1")
        self.assertEqual(pick(twins, head, colours=colours), "Generic PLA Blu @U1")   # no colour: shorter, then name


class PlainPickTest(unittest.TestCase):
    """6.2.1: a plain filament took a filled preset (CF, GF, ESD), a support preset or a special line (Translucent,
    Full Spectrum) over the plain one. Names as OrcaSlicer ships them."""
    NAMES = ["Generic PA @System", "Generic PA-CF @System", "Fiberon PA6-CF20 @Snapmaker U1",
             "Fiberon PA12-CF10 @Snapmaker U1", "Fiberon PA612-ESD @Snapmaker U1", "Snapmaker PA-CF @U1",
             "Bambu PA-CF @System", "Bambu Support For PA/PET @System", "Snapmaker PLA @U1",
             "Snapmaker PLA Translucent @U1 0.4 nozzle", "Snapmaker PLA Full Spectrum @U1 0.4 nozzle",
             "Snapmaker PLA Eco @U1", "Snapmaker PLA Basic @U1", "Snapmaker Breakaway Support For PLA @U1",
             "Snapmaker PETG @U1", "Snapmaker PETG Translucent @U1 0.4 nozzle", "Generic PLA-CF @U1 0.4 nozzle",
             "Bambu PLA Basic @System", "Bambu PLA Aero @System", "Bambu PLA Pure @System", "Snapmaker ABS @U1",
             "Snapmaker ABS Benchy @U1"]

    def pick(self, ftype, vendor="", sub_type="", hint="U1"):
        return fm.pick_filament_preset(self.NAMES, {"type": ftype, "vendor": vendor, "sub_type": sub_type}, printer_hint=hint)

    def test_plain_nylon_takes_the_plain_preset(self):
        for vendor in ("", "Generic", "Elegoo", "Polymaker", "eSUN", "Snapmaker", "Bambu"):
            for hint in ("U1", "X1C"):
                self.assertEqual(self.pick("NYLON", vendor, hint=hint), "Generic PA @System", (vendor, hint))
        self.assertEqual(self.pick("PA", "Bambu"), "Generic PA @System")

    def test_filled_filament_keeps_its_filled_preset(self):
        self.assertEqual(self.pick("PA-CF", "Snapmaker"), "Snapmaker PA-CF @U1")
        self.assertEqual(self.pick("PA6-CF", "Fiberon"), "Fiberon PA6-CF20 @Snapmaker U1")
        self.assertEqual(self.pick("PA612-ESD", "Fiberon"), "Fiberon PA612-ESD @Snapmaker U1")
        self.assertEqual(self.pick("PLA", "Generic", "CF"), "Generic PLA-CF @U1 0.4 nozzle")   # the filler in the subtype
        self.assertEqual(fm.pick_filament_preset(["Generic PA @System"], {"type": "PA-CF"}), "Generic PA @System")
        self.assertEqual(fm.pick_filament_preset(["Snapmaker PA-CF @U1"], {"type": "PA"}), "Snapmaker PA-CF @U1")

    def test_plain_filament_takes_the_plain_line(self):
        for ftype in ("PLA", "PLA+", "pla"):
            for sub in ("", "Basic"):
                self.assertEqual(self.pick(ftype, "Snapmaker", sub), "Snapmaker PLA @U1", (ftype, sub))
        self.assertEqual(self.pick("PETG", "Snapmaker"), "Snapmaker PETG @U1")
        self.assertEqual(self.pick("PLA", "Bambu"), "Bambu PLA Basic @System")
        self.assertEqual(self.pick("ABS", "Snapmaker"), "Snapmaker ABS @U1")
        ranked = [r["name"] for r in fm.rank_filament_presets(self.NAMES, {"type": "PLA", "vendor": "Snapmaker"})]
        self.assertLess(ranked.index("Snapmaker PLA Basic @U1"), ranked.index("Snapmaker PLA Full Spectrum @U1 0.4 nozzle"))
        self.assertLess(ranked.index("Snapmaker PLA @U1"), ranked.index("Snapmaker PLA Eco @U1"))

    def test_asked_for_line_or_support_still_wins(self):
        self.assertEqual(self.pick("PLA", "Snapmaker", "Translucent"), "Snapmaker PLA Translucent @U1 0.4 nozzle")
        self.assertEqual(self.pick("PETG", "Snapmaker", "Translucent"), "Snapmaker PETG Translucent @U1 0.4 nozzle")
        self.assertEqual(self.pick("PLA", "Snapmaker", "Full Spectrum"), "Snapmaker PLA Full Spectrum @U1 0.4 nozzle")
        self.assertEqual(self.pick("PLA", "Snapmaker", "Support"), "Snapmaker Breakaway Support For PLA @U1")
        self.assertEqual(self.pick("PLA Breakaway", "Snapmaker"), "Snapmaker Breakaway Support For PLA @U1")
        self.assertEqual(self.pick("PA", "Bambu", "Support"), "Bambu Support For PA/PET @System")
        self.assertEqual(fm.pick_filament_preset(["Bambu Support For PA/PET @System"], {"type": "PA"}),
                         "Bambu Support For PA/PET @System")   # nothing else fits

    def test_parent_support_preset_goes_last(self):
        parents = [{"name": "Bambu Support For PLA @U1", "vendor": "Bambu Lab", "type": "PLA", "printers": [U1]},
                   {"name": "Generic PLA @System", "vendor": "Generic", "type": "PLA", "printers": []}]
        plain = {"name": "Red", "material": "PLA", "vendor": {"name": "Bambu Lab"}}
        self.assertEqual(fm.best_parent(plain, U1, parents), "Generic PLA @System")
        self.assertEqual(fm.best_parent({**plain, "name": "Support W"}, U1, parents), "Bambu Support For PLA @U1")
        self.assertEqual(fm.best_parent(plain, U1, parents[:1]), "Bambu Support For PLA @U1")


class RankTest(unittest.TestCase):
    def test_rank_parents_reasons(self):
        ranked = fm.rank_parents({"name": "SnapSpeed Yellow", "material": "PLA", "vendor": {"name": "Snapmaker"}}, U1,
                                 ParentTest.PARENTS, 3)
        self.assertEqual(ranked[0]["name"], "Snapmaker PLA SnapSpeed @U1")
        self.assertEqual(ranked[0]["reasons"], [["material", "PLA"], ["vendor", "Snapmaker"], ["word", "snapspeed"], ["printer", ""]])
        self.assertEqual(ranked[0]["score"], fm.parent_score(ParentTest.PARENTS[3], {"name": "SnapSpeed Yellow", "material": "PLA",
                                                                                    "vendor": {"name": "Snapmaker"}}, U1))
        self.assertEqual(len(ranked), 3)
        self.assertNotIn("Other PLA @X1C", [r["name"] for r in fm.rank_parents({"material": "PLA"}, U1, ParentTest.PARENTS)])
        self.assertIn(["extra_word", "silk"], next(r for r in fm.rank_parents({"material": "PLA"}, U1, ParentTest.PARENTS)
                                                   if r["name"] == "Generic PLA Silk @System")["reasons"])

    def test_rank_presets_reasons_and_confidence(self):
        head = {"type": "PLA", "vendor": "Polymaker", "sub_type": "Matte"}
        ranked = fm.rank_filament_presets(PickTest.NAMES, head)
        self.assertEqual(ranked[0]["name"], fm.pick_filament_preset(PickTest.NAMES, head))
        self.assertEqual(ranked[0]["reasons"], [["material", "PLA"], ["vendor", "Polymaker"], ["printer", ""]])
        bbl = next(r for r in ranked if r["name"] == "Generic PLA @BBL X1C")
        self.assertIn(["other_printer", ""], bbl["reasons"])
        self.assertNotIn("Generic PETG @U1", [r["name"] for r in ranked])
        self.assertTrue(fm.confident(ranked, fm.PRESET_MARGIN))
        self.assertFalse(fm.confident([{"score": 30}, {"score": 25}], fm.PRESET_MARGIN))
        self.assertTrue(fm.confident([{"score": 1}], fm.PRESET_MARGIN))
        self.assertFalse(fm.confident([], fm.PRESET_MARGIN))


class MatchesTest(unittest.TestCase):
    def test_keys(self):
        self.assertEqual(fm.observation_keys(12, "AA BB", "S1", "Polymaker", "PLA", "Matte"),
                         ["spool:12", "tag:aa bb", "sku:s1", "mat:polymaker|pla|matte", "mat:polymaker|pla|"])
        self.assertEqual(fm.observation_keys(material="PETG"), ["mat:|petg|"])
        self.assertEqual(fm.observation_keys(), [])
        self.assertEqual(fm.toolhead_keys({"type": "PLA", "vendor": "Generic"}, {"uid": "X1", "manufacturer": "eSUN"}, 3),
                         ["spool:3", "tag:x1", "mat:esun|pla|"])

    def test_overrides_migrate_to_the_same_picks(self):
        overrides = {"UID:AABB": "Generic PETG @U1", "SKU:S1": "Generic PLA Silk @U1", "polymaker|pla|": "Snapmaker PLA Matte @U1",
                     "junk": "x", "uid:": "y", "sku:s2": ""}
        self.assertEqual(fm.overrides_as_matches(overrides), {"tag:aabb": "Generic PETG @U1", "sku:s1": "Generic PLA Silk @U1",
                                                              "mat:polymaker|pla|": "Snapmaker PLA Matte @U1"})
        store = {"version": 1, "entries": {k: {"default": v} for k, v in fm.overrides_as_matches(overrides).items()}}
        head = {"type": "PLA", "vendor": "Generic"}
        for tag in ({"vendor": "Polymaker", "type": "PLA", "sku": "S1", "uid": "AABB"}, {"vendor": "Polymaker", "type": "PLA", "sku": "S1"},
                    {"vendor": "Polymaker", "type": "PLA"}, {"vendor": "eSUN", "type": "PLA"}):
            old = fm.override_name(PickTest.NAMES, head, tag, overrides)
            new = next((n for n in fm.recall([store], fm.toolhead_keys(head, tag)) if n in PickTest.NAMES), "")
            self.assertEqual(new, old, tag)

    def test_a_damaged_store_given_as_a_path_object_is_set_aside(self):
        import pathlib
        with tempfile.TemporaryDirectory() as d:
            path = pathlib.Path(d) / fm.MATCHES_FILE
            path.write_text("{broken", encoding="utf-8")
            fm.remember(path, {"spool:1": "A"})
            self.assertEqual(fm.load_matches(path)["entries"]["spool:1"]["default"], "A")
            self.assertEqual((pathlib.Path(d) / (fm.MATCHES_FILE + ".bad")).read_text(encoding="utf-8"), "{broken")

    def test_a_store_of_the_wrong_shape_is_set_aside_too(self):
        import pathlib
        for text in ("[]", "null", '"x"', "3", '{"version": 1, "entries": []}', '{"version": 1}'):
            with tempfile.TemporaryDirectory() as d:
                path = pathlib.Path(d) / fm.MATCHES_FILE
                path.write_text(text, encoding="utf-8")
                self.assertEqual(fm.load_matches(path), {"version": 1, "entries": {}}, text)
                with self.assertRaises(ValueError, msg=text):
                    fm.load_matches(path, strict=True)
                fm.remember(path, {"spool:1": "A"})
                self.assertEqual(fm.load_matches(path)["entries"]["spool:1"]["default"], "A", text)
                self.assertEqual((pathlib.Path(d) / (fm.MATCHES_FILE + ".bad")).read_text(encoding="utf-8"), text)
        with tempfile.TemporaryDirectory() as d:   # missing: an empty store, nothing set aside
            path = os.path.join(d, fm.MATCHES_FILE)
            self.assertEqual(fm.load_matches(path, strict=True), {"version": 1, "entries": {}})
            fm.remember(path, {"spool:1": "A"})
            self.assertFalse(os.path.exists(path + ".bad"))

    def test_store_round_trip(self):
        with tempfile.TemporaryDirectory() as d:
            path = os.path.join(d, "sub", fm.MATCHES_FILE)
            self.assertEqual(fm.load_matches(path), {"version": 1, "entries": {}})
            fm.remember(path, {"spool:1": "A"}, now=5)
            fm.remember(path, {"spool:1": "B"}, "U1", now=6)
            fm.remember(path, {"tag:x": "C"}, "U1")
            self.assertEqual(fm.load_matches(path)["entries"]["spool:1"], {"default": "A", "printers": {"U1": "B"}, "updated": 6})
            self.assertEqual(fm.recall([fm.load_matches(path)], ["spool:1"], "U1"), ["B", "A"])
            self.assertEqual(fm.recall([fm.load_matches(path)], ["spool:1"], "Kobra"), ["A"])
            other = {"version": 1, "entries": {"spool:1": {"printers": {"U1": "Z"}}}}
            self.assertEqual(fm.recall([other, fm.load_matches(path)], ["tag:x", "spool:1"], "U1"), ["C", "Z", "B", "A"])
            fm.remember(path, {"spool:1": ""}, "U1")
            fm.remember(path, {"spool:1": ""})
            self.assertNotIn("spool:1", fm.load_matches(path)["entries"])
            self.assertEqual([n for n in os.listdir(os.path.dirname(path)) if n not in (fm.MATCHES_FILE, ".matches.json.lock")], [])   # no temporary file left
            with open(path, "w", encoding="utf-8") as f:
                f.write("{broken")
            self.assertEqual(fm.load_matches(path)["entries"], {})
            with open(path, "w", encoding="utf-8") as f:
                json.dump({"version": 2, "entries": {"a": {}}}, f)
            self.assertEqual(fm.load_matches(path)["entries"], {})
            self.assertEqual(fm.recall([None, {"entries": {"k": "bad"}}], ["k"]), [])


class OfdTest(unittest.TestCase):
    INDEX = os.path.join(HERE, "fixtures", "ofd_index.json")

    def setUp(self):
        self.dir = tempfile.mkdtemp()
        with open(self.INDEX, "rb") as f:
            self.body = f.read()
        self.calls = []

    def tearDown(self):
        import shutil
        shutil.rmtree(self.dir, ignore_errors=True)

    def get(self, status=200, fail=None):
        def get(url, headers):
            self.calls.append((url, dict(headers)))
            if fail:
                raise fail
            return status, (self.body if status == 200 else b""), {"ETag": 'W/"abc"', "Last-Modified": "Sun, 22 Nov 2026 02:11:23 GMT"}
        return get

    def test_profiles_are_checked(self):
        with open(self.INDEX, encoding="utf-8") as f:
            doc = json.load(f)
        profiles = fm.ofd_profiles(doc)
        self.assertEqual(len(profiles), len(doc["profiles"]) - 2)   # the ".." path and the entry without fields
        self.assertEqual(fm.ofd_profiles({**doc, "preset_version": "3.0"}), [])
        self.assertEqual(fm.ofd_profiles([]), [])

    def test_fetch_cache_and_offline(self):
        first = fm.ofd_index(self.dir, now=1000, get=self.get())
        self.assertEqual((first["fetched"], first["stale"], first["error"]), (1000, False, ""))
        self.assertEqual(first["version"], "2026.11.22")
        self.assertEqual(self.calls, [(fm.OFD_BASE + fm.OFD_INDEX, {})])
        self.assertEqual(len(fm.ofd_index(self.dir, now=2000, get=self.get())["profiles"]), len(first["profiles"]))
        self.assertEqual(len(self.calls), 1)   # within a day: no request
        later = fm.ofd_index(self.dir, now=1000 + fm.OFD_TTL, get=self.get(304))
        self.assertEqual(self.calls[-1][1], {"If-None-Match": 'W/"abc"', "If-Modified-Since": "Sun, 22 Nov 2026 02:11:23 GMT"})
        self.assertEqual((later["fetched"], later["stale"]), (1000 + fm.OFD_TTL, False))
        offline = fm.ofd_index(self.dir, now=5 * fm.OFD_TTL, get=self.get(fail=OSError("no network")))
        self.assertEqual((offline["stale"], offline["error"], len(offline["profiles"])), (True, "no network", len(first["profiles"])))
        self.body = b"<html>not json</html>"
        broken = fm.ofd_index(self.dir, force=True, now=6 * fm.OFD_TTL, get=self.get())
        self.assertTrue(broken["error"])
        self.assertEqual(len(broken["profiles"]), len(first["profiles"]))   # the last good index stays
        calls = len(self.calls)
        self.assertEqual(len(fm.ofd_index(self.dir, now=9 * fm.OFD_TTL, get=self.get(), offline=True)["profiles"]), len(first["profiles"]))
        self.assertEqual(len(self.calls), calls)
        empty = fm.ofd_index(tempfile.mkdtemp(), now=1, get=self.get(fail=OSError("no network")))
        self.assertEqual((empty["profiles"], empty["fetched"], empty["stale"]), ([], 0, False))

    def test_rank(self):
        profiles = fm.ofd_index(self.dir, now=1, get=self.get())["profiles"]
        ranked = fm.rank_ofd(profiles, "Polymaker", "PLA", "Panchroma Matte Red")
        self.assertEqual(ranked[0]["name"], "Polymaker Dual Panchroma Matte PLA (OFD)")
        self.assertEqual(ranked[0]["reasons"], [["material", "PLA"], ["vendor", "Polymaker"], ["word", "matte"], ["word", "panchroma"]])
        self.assertTrue(all(r["source"] == "ofd" and r["path"].endswith(".json") for r in ranked))
        self.assertLessEqual(len(ranked), 5)
        self.assertEqual({r["brand"] for r in fm.rank_ofd(profiles, "eSUN", "PLA+", limit=0)}, {"eSUN 3D"})
        self.assertEqual(fm.rank_ofd(profiles, "Polymaker", "TPU"), [])
        self.assertEqual(fm.rank_ofd(profiles, "", "PLA"), [])   # no manufacturer: nothing to propose
        self.assertEqual(fm.rank_ofd(profiles, "Bambu", "Nylon")[0]["material"], "PA6")


class OfdInstallTest(unittest.TestCase):
    def setUp(self):
        with open(os.path.join(HERE, "fixtures", "ofd_presets", "sample.json"), encoding="utf-8") as f:
            self.items = json.load(f)["presets"]
        self.profile, self.preset = self.items[0]["profile"], self.items[0]["preset"]
        self.dir = tempfile.mkdtemp()
        self.calls = []

    def tearDown(self):
        import shutil
        shutil.rmtree(self.dir, ignore_errors=True)

    def get(self, preset):
        def get(url, headers):
            self.calls.append(url)
            return 200, json.dumps(preset).encode("utf-8"), {}
        return get

    def test_checks(self):
        for item in self.items:
            self.assertEqual(fm.ofd_problem(item["preset"], item["profile"]), "")
        p, prof = self.preset, self.profile
        self.assertIn("parent", fm.ofd_problem(p, prof, parents={"Generic PETG @System"}))
        self.assertEqual(fm.ofd_problem(p, prof, parents={p["inherits"]}), "")
        self.assertIn("unknown setting", fm.ofd_problem({**p, "post_process": ["rm -rf /"]}, prof))
        self.assertIn("not a number", fm.ofd_problem({**p, "nozzle_temperature": ["inf"]}, prof))
        self.assertIn("not a number", fm.ofd_problem({**p, "nozzle_temperature": ["nan"]}, prof))
        self.assertIn("not a list", fm.ofd_problem({**p, "nozzle_temperature": 210}, prof))
        self.assertIn("name", fm.ofd_problem({**p, "name": "Generic PLA"}, {**prof, "profile_name": "Generic PLA"}))
        self.assertIn("name", fm.ofd_problem({**p, "name": "a/b (OFD)"}, {**prof, "profile_name": "a/b (OFD)"}))
        self.assertIn("parent", fm.ofd_problem({**p, "inherits": "Other"}, prof))
        self.assertEqual(fm.ofd_problem([], prof), "not a preset")

    def test_fetched_once_then_kept(self):
        preset, problem = fm.ofd_preset(self.dir, self.profile, get=self.get(self.preset))
        self.assertEqual((problem, preset["name"]), ("", self.profile["profile_name"]))
        self.assertEqual(self.calls, [fm.OFD_BASE + self.profile["path"]])
        self.assertEqual(fm.ofd_preset(self.dir, self.profile, offline=True, get=self.get(self.preset))[1], "")
        self.assertEqual(len(self.calls), 1)
        bad = tempfile.mkdtemp()
        self.addCleanup(__import__("shutil").rmtree, bad, True)
        self.assertEqual(fm.ofd_preset(bad, self.profile, offline=True), (None, "not fetched yet"))
        self.assertIn("unknown setting", fm.ofd_preset(bad, self.profile, get=self.get({**self.preset, "x": ["1"]}))[1])
        self.assertFalse(os.path.exists(os.path.join(bad, fm.OFD_PRESETS)))   # a refused preset is not kept

    def test_flatten(self):
        parent = {"nozzle_temperature": "200,200", "filament_flow_ratio": "0.98,0.98", "filament_id": "OFDSrzZ8",
                  "inherits": "", "compatible_printers": "", "filament_settings_id": "\"Generic PLA @System\"", "name": "Generic PLA @System"}
        fid = fm.own_filament_id("UOD", self.profile["id"])
        self.assertTrue(fid.startswith("UOD") and len(fid) == 13)
        self.assertEqual(fid, fm.own_filament_id("UOD", self.profile["id"]))
        flat = fm.flatten_ofd(self.preset, parent, fid, "_local/x/" + self.preset["name"])
        self.assertEqual((flat["inherits"], flat["filament_id"], flat["compatible_printers"]), ("", fid, []))
        self.assertEqual(flat["nozzle_temperature"], [self.preset["nozzle_temperature"][0]] * 2)   # one per nozzle variant
        self.assertEqual(flat["filament_flow_ratio"], "0.98,0.98")   # the parent's, as OrcaSlicer wrote it
        self.assertEqual(flat["filament_settings_id"], ["_local/x/" + self.preset["name"]])
        self.assertNotIn("is_custom_defined", flat)

    def test_safe_preset_name(self):
        self.assertEqual(fm.safe_preset_name("Polymaker Panchroma (OFD)"), "Polymaker Panchroma (OFD)")
        self.assertEqual(fm.safe_preset_name('a/b\\c:d*?"<>|;@e (OFD)'), "a b c d e (OFD)")
        self.assertEqual(fm.safe_preset_name("Confetti PLA (OFD)"), "C\u200bonfetti PLA (OFD)")
        self.assertEqual(fm.safe_preset_name("CON"), "_CON")
        self.assertEqual(len(fm.safe_preset_name("x" * 300)), 100)
        # Review round 4: a name of wide characters fits a 255-byte file name with ".json", cut at whole characters.
        wide = fm.safe_preset_name("\u754c" * 100)
        self.assertLessEqual(len((wide + ".json").encode("utf-8")), 255)
        self.assertEqual(wide, "\u754c" * 66)

    def test_install_bundle(self):
        root = self.dir
        os.makedirs(os.path.join(root, "user", "123", "filament"))
        mine = os.path.join(root, "user", "123", "filament", "Mine.json")
        with open(mine, "w", encoding="utf-8") as f:
            f.write("{}")
        self.assertEqual(fm.user_folders(root, [mine]), ["123"])
        self.assertEqual(fm.user_folders(root, ["/elsewhere/x.json"]), ["123", "default"])
        reloads = []

        def reload(bundle):
            reloads.append(bundle)
            if len(reloads) == 1:
                raise RuntimeError("bundle folder does not exist for this user")
        folder = fm.install_bundle(root, ["999", "123"], "u1control_ofd", "U1 Control (OFD)", "1.0", {"A (OFD).json": {"name": "A (OFD)"}}, reload)
        self.assertEqual(folder, "123")
        bundle = os.path.join(root, "user", "123", "_local", "u1control_ofd")
        self.assertTrue(os.path.exists(os.path.join(bundle, "filament", "A (OFD).json")))
        self.assertFalse(os.path.exists(os.path.join(root, "user", "999", "_local", "u1control_ofd", "filament", "A (OFD).json")))
        with open(mine, encoding="utf-8") as f:
            self.assertEqual(f.read(), "{}")   # the user's own preset untouched

        def refuse(bundle):
            raise RuntimeError("OrcaSlicer refused the bundle")
        with self.assertRaises(RuntimeError):
            fm.install_bundle(root, ["123"], "u1control_ofd", "U1 Control (OFD)", "1.0",
                              {"A (OFD).json": {"name": "changed"}, "B (OFD).json": {"name": "B"}}, refuse)
        with open(os.path.join(bundle, "filament", "A (OFD).json"), encoding="utf-8") as f:
            self.assertEqual(json.load(f), {"name": "A (OFD)"})   # put back as it was
        self.assertFalse(os.path.exists(os.path.join(bundle, "filament", "B (OFD).json")))


if __name__ == "__main__":
    unittest.main()
