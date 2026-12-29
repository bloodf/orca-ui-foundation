"""python3 -m unittest discover -s python/tests (part of npm run check)."""

import os
import sys
import unittest
from types import SimpleNamespace

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
# OUI_PYTHON: run against another copy of filmatch (python/slim, see test_slim.py).
if os.environ.get("OUI_PYTHON"):
    sys.path.insert(0, os.environ["OUI_PYTHON"])

import projectsync as ps  # noqa: E402

TOOL_REFUSED = "tools_not_allowed"


class FakeHost:
    """orca.host with a filament list; tools / set_slot_color / filament_colour-in-transaction as asked."""

    def __init__(self, project, tools=False, slot_color=False, tx_colour=False, refuse=()):
        self.project = [dict(p) for p in project]
        self.calls, self.tx_colour, self.refuse = [], tx_colour, set(refuse)
        filament = SimpleNamespace(begin_update=self._begin)
        if slot_color:
            filament.set_slot_color = lambda n, colours: self._colour(n, colours[0], "set_slot_color")
        self.preset = SimpleNamespace(filament=filament)
        if tools:
            self.tools = SimpleNamespace(call=self._tool)

    def _begin(self, slot, name):
        if slot > len(self.project):
            raise ValueError("filament slot %d out of range" % slot)
        if name in self.refuse:
            raise RuntimeError("preset %r is not compatible" % name)
        host, values = self, {}

        class Tx:
            def set(self, key, value):
                if key == "filament_colour" and not host.tx_colour:
                    raise KeyError("filament_colour is not a filament preset setting")
                values[key] = value

            def commit(self):
                host.calls.append(("preset", slot, name))
                host.project[slot - 1]["preset"] = name
                if "filament_colour" in values:
                    host._colour(slot, values["filament_colour"], "tx")
        return Tx()

    def _colour(self, slot, colour, how):
        self.calls.append((how, slot, colour))
        self.project[slot - 1]["colour"] = colour

    def _tool(self, name, args=None):
        self.calls.append(("tool", name, args))
        if name == "filament_add":
            self.project.append({"preset": "Generic PLA", "colour": "#FFFFFF"})
        elif name == "filament_set_colour":
            self.project[args["filament_slot"] - 1]["colour"] = args["colour"]
        else:
            raise AssertionError("unexpected tool " + name)


def sync(printer, project, **host_kwargs):
    host = FakeHost(project, **host_kwargs)
    logs = []
    result = ps.apply(ps.plan(printer, project), SimpleNamespace(host=host), log=logs.append)
    return host, result, logs


def slot(ftype, colour, preset="", loaded=True):
    return {"type": ftype, "colour": colour, "preset": preset, "loaded": loaded}


PROJECT2 = [{"preset": "Generic PLA", "colour": "#FFFFFF"}, {"preset": "Generic PLA", "colour": "#FFFFFF"}]


class PlanTest(unittest.TestCase):
    def test_equal_slots(self):
        p = ps.plan([slot("PLA", "ff0000", "Brand PLA"), slot("PETG", "00ff00", "Brand PETG")], PROJECT2)
        self.assertEqual(p["add"], 0)
        self.assertEqual([(s["slot"], s["preset"], s["colour"]) for s in p["steps"]],
                         [(1, "Brand PLA", "#FF0000"), (2, "Brand PETG", "#00FF00")])

    def test_unchanged_is_none(self):
        p = ps.plan([slot("PLA", "#ffffff", "Generic PLA")], PROJECT2)
        self.assertEqual((p["steps"][0]["preset"], p["steps"][0]["colour"]), (None, None))

    def test_more_printer_slots(self):
        p = ps.plan([slot("PLA", "#111111")] * 4, PROJECT2)
        self.assertEqual((p["count"], p["add"], len(p["steps"])), (2, 2, 4))

    def test_fewer_printer_slots(self):
        p = ps.plan([slot("PLA", "#111111")], PROJECT2 * 2)
        self.assertEqual((p["add"], [s["slot"] for s in p["steps"]]), (0, [1]))

    def test_empty_slots_skipped(self):
        printer = [slot("PLA", "#111111", loaded=False), slot("PETG", "#222222", "Brand PETG"), slot("", "", loaded=False),
                   slot("ABS", "#333333", "Brand ABS")]
        p = ps.plan(printer, PROJECT2)
        self.assertEqual([(s["slot"], s["preset"]) for s in p["steps"]], [(1, "Brand PETG"), (2, "Brand ABS")])
        self.assertEqual(p["add"], 0)

    def test_keep_positions(self):
        printer = [slot("PLA", "#111111", loaded=False), slot("PETG", "#222222", "Brand PETG")]
        p = ps.plan(printer, PROJECT2, keep_positions=True)
        self.assertEqual([s["slot"] for s in p["steps"]], [2])

    def test_missing_preset_falls_back_to_generic(self):
        p = ps.plan([slot("PETG", "#222222"), slot("PLA Silk", "#222222", "Gone PLA")], PROJECT2,
                    available=["Generic PETG @System", "Generic PLA Silk", "Brand PLA"])
        self.assertEqual([s["preset"] for s in p["steps"]], ["Generic PETG @System", "Generic PLA Silk"])

    def test_no_generic_keeps_preset(self):
        p = ps.plan([slot("Unobtainium", "#222222")], PROJECT2, available=["Generic PLA"])
        self.assertIsNone(p["steps"][0]["preset"])
        self.assertEqual(p["steps"][0]["colour"], "#222222")


class ApplyTest(unittest.TestCase):
    def test_tools_present_sets_colour_and_adds_slots(self):
        host, (done, problems), _ = sync([slot("PLA", "#ff0000", "Brand PLA")] * 3, PROJECT2, tools=True)
        self.assertEqual(problems, [])
        self.assertEqual(len(host.project), 3)
        self.assertEqual([p["colour"] for p in host.project], ["#FF0000"] * 3)
        self.assertEqual([d[0] for d in done], [1, 2, 3])
        self.assertNotIn("filament_delete", [c[1] for c in host.calls if c[0] == "tool"])

    def test_tools_absent_presets_only_with_notes(self):
        host, (done, problems), _ = sync([slot("PLA", "#ff0000", "Brand PLA")] * 3, PROJECT2)
        self.assertEqual([p["preset"] for p in host.project], ["Brand PLA", "Brand PLA"])
        self.assertEqual([p["colour"] for p in host.project], ["#FFFFFF", "#FFFFFF"])
        self.assertEqual(done, [[1, "Brand PLA"], [2, "Brand PLA"]])
        self.assertEqual(problems, [["add_slots", 1], ["colour_by_hand", None]])

    def test_extra_project_slots_left_alone(self):
        project = PROJECT2 * 2
        host, (done, problems), _ = sync([slot("PETG", "#00ff00", "Brand PETG")], project, tools=True)
        self.assertEqual(len(host.project), 4)
        self.assertEqual([p["preset"] for p in host.project], ["Brand PETG"] + ["Generic PLA"] * 3)
        self.assertEqual(problems, [])

    def test_set_slot_color(self):
        host, (_, problems), _ = sync([slot("PLA", "#ff0000", "Brand PLA")], PROJECT2, slot_color=True)
        self.assertIn(("set_slot_color", 1, "#FF0000"), host.calls)
        self.assertEqual(problems, [])

    def test_colour_in_transaction(self):
        host, (_, problems), _ = sync([slot("PLA", "#ff0000")], PROJECT2, tx_colour=True)
        self.assertIn(("tx", 1, "#FF0000"), host.calls)
        self.assertEqual(problems, [])

    def test_failing_slot_does_not_stop_others(self):
        printer = [slot("PLA", "#ff0000", "Bad PLA"), slot("PETG", "#00ff00", "Brand PETG")]
        host, (done, problems), logs = sync(printer, PROJECT2, tools=True, refuse={"Bad PLA"})
        self.assertEqual(done, [[2, "Brand PETG"]])
        self.assertEqual(problems, [["slot_failed", 1]])
        self.assertTrue(any("not compatible" in line for line in logs))

    def test_refused_tools_become_notes(self):
        host = FakeHost(PROJECT2)

        def refuse(name, args=None):
            raise RuntimeError(TOOL_REFUSED)
        host.tools = SimpleNamespace(call=refuse)
        logs = []
        printer = [slot("PLA", "#ff0000", "Brand PLA")] * 3
        done, problems = ps.apply(ps.plan(printer, PROJECT2), SimpleNamespace(host=host), log=logs.append)
        self.assertEqual(len(done), 2)
        self.assertEqual(problems, [["add_slots", 1], ["colour_by_hand", None]])
        self.assertTrue(all(TOOL_REFUSED not in ps.text(done, problems, lang) for lang in ps.TEXT))
        self.assertTrue(any(TOOL_REFUSED in line for line in logs))


class RefusedToolsColour(unittest.TestCase):
    def test_refused_tools_fall_back_to_set_slot_color(self):
        """A host with plugin tools not allowed (ToolError tools_not_allowed) but set_slot_color: colours still set."""
        host = FakeHost(PROJECT2, slot_color=True)

        def refuse(name, args=None):
            raise RuntimeError(TOOL_REFUSED)
        host.tools = SimpleNamespace(call=refuse)
        printer = [slot("PLA", "#ff0000", "Brand PLA"), slot("PETG", "#00ff00", "Brand PETG")]
        done, problems = ps.apply(ps.plan(printer, PROJECT2), SimpleNamespace(host=host), log=lambda m: None)
        self.assertEqual([p["colour"] for p in host.project], ["#FF0000", "#00FF00"])
        self.assertEqual(problems, [])
        self.assertEqual(len(done), 2)


class TextTest(unittest.TestCase):
    def test_every_language_has_every_string(self):
        for lang, words in ps.TEXT.items():
            self.assertEqual(set(words), set(ps.TEXT["en"]), lang)

    def test_add_slots_has_plural_forms(self):
        """ru: 1 слот, 2 слота, 5 слотов, 21 слот; pl: 1 miejsce, 2 miejsca, 5 miejsc, 22 miejsca; cs: 1 pozici, 3 pozice, 5 pozic."""
        said = lambda lang, n: ps.problem_text(["add_slots", n], lang)
        self.assertIn("1 слот ", said("ru", 1))
        self.assertIn("2 слота ", said("ru", 2))
        self.assertIn("5 слотов ", said("ru", 5))
        self.assertIn("11 слотов ", said("ru", 11))
        self.assertIn("21 слот ", said("ru", 21))
        self.assertIn("1 miejsce ", said("pl", 1))
        self.assertIn("22 miejsca ", said("pl", 22))
        self.assertIn("5 miejsc ", said("pl", 5))
        self.assertIn("12 miejsc ", said("pl", 12))
        self.assertIn("1 pozici ", said("cs", 1))
        self.assertIn("3 pozice ", said("cs", 3))
        self.assertIn("5 pozic ", said("cs", 5))
        self.assertIn("1 filament slot ", said("en", 1))
        self.assertIn("4 Filamentplätze ", said("de", 4))
        self.assertIn("3 个耗材槽", said("zh-CN", 3))
        self.assertIn("1 posizione ", said("it", 1))
        self.assertIn("2 posizioni ", said("it", 2))
        self.assertIn("1 emplacement ", said("fr", 1))
        self.assertIn("2 emplacements ", said("fr", 2))
        for lang in ps.TEXT:
            for n in range(0, 30):
                self.assertNotIn("(", said(lang, n), (lang, n))

    def test_language_tags(self):
        self.assertEqual([ps.language(t) for t in ("pt_BR", "de-AT", "zh_CN", "ru_RU", "it_IT", "fr_CA", "nl", None)],
                         ["pt-BR", "de", "zh-CN", "ru", "it", "fr", "en", "en"])

    def test_text(self):
        line = ps.text([[1, "Spooler/Brand PLA @Snapmaker U1"]], [["add_slots", 2], ["colour_by_hand", None], ["colour_by_hand", None]])
        self.assertEqual(line, "Project filaments set from the printer. Add 2 filament slots with + above the filament "
                               "list, then sync again. Only the colours are left to you: click each filament's colour "
                               "to match, as this OrcaSlicer doesn't let plugins set colours.")
        self.assertNotIn("Brand PLA", line)
        self.assertEqual(ps.text([], [], "pt_BR"), "Os filamentos do projeto já correspondem à impressora.")

    def test_summary_severity(self):
        self.assertEqual(ps.summary([[1, "A"]], []), {"severity": "ok", "text": "Project filaments set from the printer."})
        self.assertEqual(ps.summary([], [])["severity"], "ok")
        self.assertEqual(ps.summary([[1, "A"]], [["colour_by_hand", None]])["severity"], "warn")
        self.assertEqual(ps.summary([[1, "A"]], [["add_slots", 1]])["severity"], "warn")
        failed = ps.summary([[1, "A"]], [["slot_failed", 2], ["colour_by_hand", None], ["slot_failed", 3], ["slot_failed", 2]])
        self.assertEqual(failed["severity"], "error")
        self.assertEqual(failed["text"], "Project filaments set from the printer. Only the colours are left to you: click "
                                         "each filament's colour to match, as this OrcaSlicer doesn't let plugins set "
                                         "colours. Not changed: filament 2, 3.")
        for lang in ps.TEXT:
            self.assertTrue(ps.summary([[1, "A"]], [["slot_failed", 4]], lang)["text"])

    def test_preset_label(self):
        self.assertEqual(ps.preset_label("Spooler/3D Procer PLA Bege claro @Snapmaker U1"), "3D Procer PLA Bege claro")
        self.assertEqual(ps.preset_label("_local/spooler/PLA Matte - Black @X1"), "PLA Matte - Black")
        self.assertEqual(ps.preset_label("Spooler/PLA @U1", keep_printer=True), "PLA @U1")
        self.assertEqual(ps.preset_label("Generic PLA @System"), "Generic PLA")
        self.assertEqual(ps.preset_label("@System"), "@System")
        self.assertEqual(ps.preset_label(None), "")

    def test_refused_set_slot_color_is_asked_once(self):
        """No tools, set_slot_color refuses: one call, one log line, then colours by hand (not the same call twice)."""
        host, logs = FakeHost(PROJECT2), []

        def refuse(n, colours):
            host.calls.append(("set_slot_color", n))
            raise RuntimeError("refused")
        host.preset.filament.set_slot_color = refuse
        printer = [slot("PLA", "#ff0000", "Brand PLA"), slot("PETG", "#00ff00", "Brand PETG")]
        done, problems = ps.apply(ps.plan(printer, PROJECT2), SimpleNamespace(host=host), log=logs.append)
        self.assertEqual([c for c in host.calls if c[0] == "set_slot_color"], [("set_slot_color", 1)])
        self.assertEqual(sum("refused" in line for line in logs), 1)
        self.assertIn(["colour_by_hand", None], problems)

    def test_refused_tools_then_refused_set_slot_color(self):
        """tools refuse, set_slot_color refuses too: one of each, then colours by hand for every other slot."""
        host, logs = FakeHost(PROJECT2), []

        def refuse_tool(name, args=None):
            host.calls.append(("tool", name))
            raise RuntimeError(TOOL_REFUSED)

        def refuse_slot(n, colours):
            host.calls.append(("set_slot_color", n))
            raise RuntimeError("refused")
        host.tools = SimpleNamespace(call=refuse_tool)
        host.preset.filament.set_slot_color = refuse_slot
        printer = [slot("PLA", "#ff0000", "Brand PLA"), slot("PETG", "#00ff00", "Brand PETG")]
        done, problems = ps.apply(ps.plan(printer, PROJECT2), SimpleNamespace(host=host), log=logs.append)
        self.assertEqual([c for c in host.calls if c[0] != "preset"],
                         [("tool", "filament_set_colour"), ("set_slot_color", 1)])
        self.assertIn(["colour_by_hand", None], problems)

if __name__ == "__main__":
    unittest.main()
