"""Edge cases of filmatch, pagehost and projectsync not covered by their main tests (2026-12 review)."""

import io
import json
import os
import shutil
import sys
import tempfile
import unittest
import urllib.error
from types import SimpleNamespace
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, HERE)

import filmatch as fm  # noqa: E402
import pagehost  # noqa: E402
import projectsync as ps  # noqa: E402
from test_projectsync import FakeHost, slot  # noqa: E402

SID = "0123456789abcdef0123456789abcdef"


def tempdir(test):
    path = tempfile.mkdtemp()
    test.addCleanup(shutil.rmtree, path, True)
    return path


# --- filmatch --------------------------------------------------------------------------------------


class ColourEdges(unittest.TestCase):
    def test_bad_and_odd_input(self):
        for value in (None, "", "#12345", "#1234567", "red", "#GGGGGG", "#00ff00 x"):
            self.assertIsNone(fm.norm_colour(value), value)
        self.assertEqual(fm.norm_colour(" #00ff00 "), "#00FF00")
        self.assertEqual(fm.norm_colour(123456), "#123456")   # a number reads as its digits
        self.assertEqual(fm.colour_distance("#000000", None), 765.0)
        self.assertEqual(fm.colour_distance("#ABCDEF", "abcdefff"), 0)
        self.assertIsNone(fm.colour_diff("#00000", "#000000"))
        self.assertIsNone(fm.colour_diff(None, "#000000"))
        self.assertEqual(fm.colour_diff("#000000FF", "000000"), 0)


class MaterialEdges(unittest.TestCase):
    def test_empty_unicode_and_unknown(self):
        self.assertEqual(fm.material_base(None), "")
        self.assertEqual(fm.material_base("  123"), "")
        self.assertEqual(fm.material_key("pla+ silk ✨"), "PLA+SILK")
        self.assertIsNone(fm.generic_family(None))
        self.assertIsNone(fm.generic_family("unobtainium"))
        self.assertEqual(fm.generic_family("  pla   silk "), "PLA Silk")
        self.assertEqual(fm.generic_family("eSUN PLA-CF Matte"), "PLA-CF")   # the longest whole word
        self.assertEqual(fm.generic_family("XPLA"), None)                    # not a whole word
        self.assertEqual(fm.generic_filament_id("wood"), "")
        self.assertEqual(fm.generic_filament_id("nylon"), fm.GENERIC_IDS["PA"])

    def test_type_score(self):
        self.assertEqual(fm.type_score("PLA", "pla+"), 6)      # an alias
        self.assertEqual(fm.type_score("PLA", "PLA-CF"), 1)    # a variant
        self.assertEqual(fm.type_score("", "PLA"), -1)
        self.assertEqual(fm.type_score("PETG", "PLA"), -1)


class ParentEdges(unittest.TestCase):
    def test_candidate_without_vendor_and_filament_without_vendor(self):
        cand = {"name": "PLA @System", "vendor": "", "type": "PLA", "printers": []}
        score, reasons = fm.parent_reasons(cand, {"material": "PLA"}, "P1")
        self.assertEqual((score, reasons), (6, [["material", "PLA"]]))
        self.assertEqual(fm.parent_reasons({**cand, "printers": ["Other"]}, {"material": "PLA"}, "P1"), (None, []))
        self.assertEqual(fm.parent_score({**cand, "type": "ABS"}, {"material": "PLA"}, "P1"), None)
        self.assertEqual(fm.best_parent({"material": "PLA"}, "P1", []), "")
        self.assertFalse(fm.confident([], 3))
        self.assertTrue(fm.confident([{"score": 1}], 3))
        self.assertFalse(fm.confident([{"score": 4}, {"score": 2}], 3))
        self.assertEqual(len(fm.rank_parents({"material": "PLA"}, "P1", [cand, cand], limit=1)), 1)


class PresetEdges(unittest.TestCase):
    def test_scores_without_printer_or_vendor(self):
        head = {"type": "PLA", "vendor": "", "sub_type": ""}
        ranked = fm.rank_filament_presets(["PLA Basic", "PLA 0.4 nozzle", "PETG"], head)
        self.assertEqual([r["name"] for r in ranked], ["PLA 0.4 nozzle", "PLA Basic"])
        self.assertIn(["nozzle", "0.4"], ranked[0]["reasons"])
        self.assertEqual(fm.rank_filament_presets(["PLA"], {"type": ""}), [])
        self.assertEqual(fm.rank_filament_presets(["PLA"], {"type": "PLA"}, limit=0), fm.rank_filament_presets(["PLA"], {"type": "PLA"}))

    def test_regex_characters_in_printer_hint_and_type(self):
        head = {"type": "PLA+", "vendor": "a.b"}
        ranked = fm.rank_filament_presets(["a.b PLA+ @(U1)", "axb PLA @U1"], head, printer_hint="(U1)")
        self.assertEqual(ranked[0]["name"], "a.b PLA+ @(U1)")

    def test_preference_not_in_names_is_ignored(self):
        head = {"type": "PLA", "vendor": "eSUN"}
        self.assertEqual(fm.pick_filament_preset(["eSUN PLA"], head, preference=lambda *a: "Gone"), "eSUN PLA")
        self.assertEqual(fm.pick_filament_preset(["eSUN PLA"], head, preference=lambda *a: None), "eSUN PLA")
        self.assertEqual(fm.pick_filament_preset([], head), "")
        self.assertEqual(fm.override_name(["X"], head, None, {"eSUN|PLA|": "Gone"}), "")
        self.assertEqual(fm.override_name(["X"], head, None, None), "")


class MatchesEdges(unittest.TestCase):
    def test_keys_and_migration_edges(self):
        self.assertEqual(fm.observation_keys(), [])
        self.assertEqual(fm.observation_keys(spool_id=0), ["spool:0"])
        self.assertEqual(fm.observation_keys(uid="  ", sku=None, material="  "), [])
        self.assertEqual(fm.toolhead_keys({"type": "PLA"}), ["mat:|pla|"])
        self.assertEqual(fm.overrides_as_matches({"uid:": "A", "sku:": "B", "x": "C", "a|b": " ", "sku:1": 5}), {})
        self.assertEqual(fm.overrides_as_matches(None), {})

    def test_load_bad_stores(self):
        d = tempdir(self)
        path = os.path.join(d, "m.json")
        for content in ("", "[]", '{"version": 2, "entries": {}}', '{"version": 1, "entries": []}', "\xff"):
            with open(path, "w", encoding="latin-1") as f:
                f.write(content)
            self.assertEqual(fm.load_matches(path), {"version": 1, "entries": {}})
        self.assertEqual(fm.load_matches(None)["entries"], {})
        self.assertEqual(fm.load_matches(os.path.join(d, "missing.json"))["entries"], {})

    def test_recall_skips_bad_entries(self):
        stores = [None, {"entries": {"k": "x"}}, {"entries": {"k": {"printers": [], "default": 5}}},
                  {"entries": {"k": {"printers": {"P": "A"}, "default": "B"}}}, {"entries": {"k": {"default": "A"}}}]
        self.assertEqual(fm.recall(stores, ["k"], "P"), ["A", "B"])
        self.assertEqual(fm.recall(stores, ["k"]), ["B", "A"])
        self.assertEqual(fm.recall([], ["k"]), [])

    def test_remember_in_the_current_folder_and_forgetting(self):
        d = tempdir(self)
        cwd = os.getcwd()
        os.chdir(d)
        self.addCleanup(os.chdir, cwd)
        fm.remember("m.json", {"k": "A"}, now=1)
        fm.remember("m.json", {"k": "B"}, printer="P", now=2)
        self.assertEqual(fm.load_matches("m.json")["entries"]["k"], {"default": "A", "printers": {"P": "B"}, "updated": 2})
        fm.remember("m.json", {"k": ""}, printer="P", now=3)
        store = fm.remember("m.json", {"k": ""}, now=4)
        self.assertEqual(store["entries"], {})
        self.assertEqual(sorted(os.listdir(d)), [".m.json.lock", "m.json"])   # the lock file stays

    def test_remember_unicode_survives(self):
        d = tempdir(self)
        path = os.path.join(d, "sub", "m.json")
        fm.remember(path, {"mat:ésun|pla|": "eSUN PLA 丝"}, now=1)
        self.assertEqual(fm.load_matches(path)["entries"]["mat:ésun|pla|"]["default"], "eSUN PLA 丝")

    def test_remember_write_failure_leaves_no_temp_file(self):
        d = tempdir(self)
        path = os.path.join(d, "m.json")
        with mock.patch.object(fm.os, "replace", side_effect=OSError("disk full")):
            with self.assertRaises(OSError):
                fm.remember(path, {"k": "A"})
        self.assertEqual(os.listdir(d), [".m.json.lock"])
        with mock.patch.object(fm.os, "replace", side_effect=OSError("disk full")), \
                mock.patch.object(fm.os, "remove", side_effect=OSError("busy")):
            with self.assertRaises(OSError):
                fm.remember(path, {"k": "A"})


class Response:
    def __init__(self, body, status=200, headers=None):
        self.body, self.status, self.headers = body, status, headers or {"ETag": "x"}

    def read(self, n):
        return self.body[:n]

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


class OfdEdges(unittest.TestCase):
    def setUp(self):
        self.dir = tempdir(self)
        with open(os.path.join(HERE, "fixtures", "ofd_index.json"), "rb") as f:
            self.body = f.read()

    def test_get(self):
        with mock.patch.object(fm.urllib.request, "urlopen", return_value=Response(b"{}")) as urlopen:
            self.assertEqual(fm._ofd_get("https://example.com/x", {"If-None-Match": "y"}), (200, b"{}", {"ETag": "x"}))
            request = urlopen.call_args[0][0]
            self.assertEqual(request.get_header("If-none-match"), "y")
            self.assertEqual(urlopen.call_args[1]["timeout"], fm.OFD_TIMEOUT)
        with mock.patch.object(fm.urllib.request, "urlopen", return_value=Response(b"x" * (fm.OFD_MAX_BYTES + 1))):
            with self.assertRaises(ValueError):
                fm._ofd_get("https://example.com/x")
        not_modified = urllib.error.HTTPError("u", 304, "Not Modified", None, None)
        with mock.patch.object(fm.urllib.request, "urlopen", side_effect=not_modified):
            self.assertEqual(fm._ofd_get("https://example.com/x"), (304, b"", {}))
        gone = urllib.error.HTTPError("u", 404, "Not Found", None, None)
        with mock.patch.object(fm.urllib.request, "urlopen", side_effect=gone):
            with self.assertRaises(urllib.error.HTTPError):
                fm._ofd_get("https://example.com/x")

    def test_write_failure_keeps_the_old_index_and_no_temp_file(self):
        get = lambda url, headers: (200, self.body, {})  # noqa: E731
        with mock.patch.object(fm.os, "replace", side_effect=OSError("read-only")):
            result = fm.ofd_index(self.dir, now=1, get=get)
            self.assertEqual((result["profiles"], result["error"]), ([], "read-only"))
            with mock.patch.object(fm.os, "remove", side_effect=OSError("busy")):
                self.assertEqual(fm.ofd_index(self.dir, now=1, get=get)["error"], "read-only")
        self.assertEqual([n for n in os.listdir(self.dir) if not n.endswith(".tmp")], [".index.json.lock"])   # no index

    def test_index_with_no_readable_presets_is_an_error(self):
        get = lambda url, headers: (200, json.dumps({"preset_version": "9", "profiles": []}).encode(), {})  # noqa: E731
        result = fm.ofd_index(self.dir, now=1, get=get)
        self.assertEqual(result["profiles"], [])
        self.assertIn("no presets", result["error"])
        get = lambda url, headers: (200, b"\xff\xfe", {})  # noqa: E731
        self.assertTrue(fm.ofd_index(self.dir, now=1, get=get)["error"])

    def test_kept_index_unreadable_or_meta_odd(self):
        get = lambda url, headers: (200, self.body, {"etag": "lower", "last-modified": "then"})  # noqa: E731
        fm.ofd_index(self.dir, now=1, get=get)
        with open(os.path.join(self.dir, fm.OFD_META), encoding="utf-8") as f:
            meta = json.load(f)
        self.assertEqual((meta["etag"], meta["last_modified"]), ("lower", "then"))
        with open(os.path.join(self.dir, fm.OFD_INDEX), "w", encoding="utf-8") as f:
            f.write("{not json")
        self.assertEqual(fm.ofd_index(self.dir, now=2, offline=True)["profiles"], [])
        with open(os.path.join(self.dir, fm.OFD_META), "w", encoding="utf-8") as f:
            f.write('["a list"]')
        with open(os.path.join(self.dir, fm.OFD_INDEX), "wb") as f:
            f.write(self.body)
        kept = fm.ofd_index(self.dir, now=2, offline=True)
        self.assertTrue(kept["profiles"])
        self.assertEqual((kept["fetched"], kept["version"]), (0, ""))

    def test_rank_edges(self):
        profiles = [{"brand": "eSUN 3D", "material": "PLA", "filament": "PLA+ Silk", "profile_name": "eSUN PLA (OFD)",
                     "id": "1", "path": "a.json", "inherits": "Generic PLA @System"},
                    {"brand": "Es", "material": "PLA", "filament": "x", "profile_name": "Es PLA (OFD)",
                     "id": "2", "path": "b.json", "inherits": "Generic PLA @System"},
                    {"brand": "eSUN", "material": "PETG", "filament": "x", "profile_name": "eSUN PETG (OFD)",
                     "id": "3", "path": "c.json", "inherits": "Generic PETG @System"}]
        self.assertEqual(fm.rank_ofd(profiles, "es", "PLA"), [])        # too short to name a manufacturer
        self.assertEqual(fm.rank_ofd(profiles, "eSUN", ""), [])
        ranked = fm.rank_ofd(profiles, "eSUN", "PLA", "silk", limit=0)
        self.assertEqual([r["id"] for r in ranked], ["1"])
        self.assertIn(["word", "silk"], ranked[0]["reasons"])

    def test_profile_paths(self):
        doc = {"preset_version": 2, "profiles": [
            {k: "x" for k in fm.OFD_FIELDS} | {"path": p} for p in ("/abs.json", "a/../b.json", "a\\b.json", "a.txt", "ok/a.json")]
            + ["not a dict", {k: " " for k in fm.OFD_FIELDS}]}
        self.assertEqual([p["path"] for p in fm.ofd_profiles(doc)], ["ok/a.json"])
        self.assertEqual(fm.ofd_profiles({"preset_version": "2", "profiles": "x"}), [])

    def test_finite(self):
        for text, ok in (("1", True), ("-2.5", True), ("50%", True), ("", False), ("%", False), ("abc", False),
                         ("1e999", False), ("-inf", False), ("nan", False)):
            self.assertEqual(fm._finite(text), ok, text)

    def test_preset_problems(self):
        profile = {"profile_name": "A (OFD)", "inherits": "Generic PLA @System", "id": "../../x", "path": "a.json"}
        good = {"name": "A (OFD)", "inherits": "Generic PLA @System", "nozzle_temperature": ["nil", "210"]}
        self.assertEqual(fm.ofd_problem(good, profile), "")
        self.assertIn("text", fm.ofd_problem({**good, "filament_notes": []}, profile))
        self.assertIn("text", fm.ofd_problem({**good, "filament_notes": [1]}, profile))
        self.assertEqual(fm.ofd_problem({**good, "filament_notes": ["anything"]}, profile), "")
        for name in (" A (OFD)", "A (OFD).", "x" * 121 + " (OFD)", "A@B (OFD)", None):
            self.assertIn("name", fm.ofd_problem({**good, "name": name}, {**profile, "profile_name": name}))
        d = tempdir(self)

        def fail(url, headers):
            raise OSError("offline")
        self.assertEqual(fm.ofd_preset(d, profile, get=fail), (None, "offline"))
        preset, problem = fm.ofd_preset(d, profile, get=lambda u, h: (200, json.dumps(good).encode(), {}))
        self.assertEqual(problem, "")
        self.assertEqual(os.listdir(os.path.join(d, fm.OFD_PRESETS)), [".._.._x.json"])   # the id can't leave the folder

    def test_names_and_values(self):
        self.assertEqual(fm.safe_preset_name(None), "")
        self.assertEqual(fm.safe_preset_name(" .. "), "")
        self.assertEqual(fm.safe_preset_name("lpt1.json"), "_lpt1.json")
        self.assertEqual(fm.safe_preset_name("é"), "é")     # NFC
        self.assertEqual(fm.safe_preset_name("a​b"), "a b")
        self.assertEqual(fm.safe_preset_name("secret cert"), "s​ecret c​ert")
        self.assertEqual(fm.ofd_values({"name": "x", "nozzle_temperature": ["1"], "post": ["y"]}), {"nozzle_temperature": ["1"]})

    def test_flatten_edges(self):
        preset = {"name": "A (OFD)", "inherits": "P", "nozzle_temperature": ["210"], "filament_notes": ["n"],
                  "fan_max_speed": ["90", "80"], "filament_density": ["1.2"]}
        flat = fm.flatten_ofd(preset, {"nozzle_temperature": "", "fan_max_speed": "1,1,1", "list": ["x"]}, "UOD1")
        self.assertEqual(flat["nozzle_temperature"], ["210"])
        self.assertEqual(flat["fan_max_speed"], ["90", "80"])
        self.assertEqual(flat["filament_density"], ["1.2"])           # no parent value: as OFD gives it
        self.assertEqual(flat["filament_notes"], ["n"])
        self.assertNotIn("list", flat)
        self.assertEqual((flat["name"], flat["version"]), ("A (OFD)", "1.0.0"))


class InstallEdges(unittest.TestCase):
    def test_user_folders_edges(self):
        root = tempdir(self)
        self.assertEqual(fm.user_folders(root), ["default"])          # no user folder at all
        os.makedirs(os.path.join(root, "user", "default"))
        os.makedirs(os.path.join(root, "user", "b"))
        os.makedirs(os.path.join(root, "user", "a"))
        with open(os.path.join(root, "user", "file"), "w") as f:
            f.write("")
        self.assertEqual(fm.user_folders(root, ["", None, os.path.join(root, "user", "x.json")]), ["a", "b", "default"])

    def test_no_folder_takes_it(self):
        root = tempdir(self)
        with self.assertRaises(RuntimeError) as caught:
            fm.install_bundle(root, [], "b", "B", "1", {}, lambda b: None)
        self.assertIn("no OrcaSlicer user folder", str(caught.exception))

        def missing(bundle):
            raise RuntimeError("does not exist")
        with self.assertRaises(RuntimeError) as caught:
            fm.install_bundle(root, ["1", "2"], "b", "B", "1", {"a.json": {}}, missing)
        self.assertEqual(str(caught.exception), "does not exist")

    def test_restore_failure_is_ignored(self):
        root = tempdir(self)

        def refuse(bundle):
            raise ValueError("refused")
        with mock.patch.object(fm.os, "remove", side_effect=OSError("busy")):
            with self.assertRaises(ValueError):
                fm.install_bundle(root, ["1"], "b", "B", "1", {"a.json": {}}, refuse)


# --- pagehost --------------------------------------------------------------------------------------


class Clock:
    def __init__(self):
        self.t = 0.0

    def __call__(self):
        return self.t


class ChannelEdges(unittest.TestCase):
    def test_a_fifth_page_pushes_out_the_oldest(self):
        clock = Clock()
        ch = pagehost.Channel(clock)
        for i in range(pagehost.SESSIONS_MAX + 1):
            clock.t = i
            ch.poll("%032x" % i, 0)
        self.assertEqual(len(ch._sessions), pagehost.SESSIONS_MAX)
        self.assertNotIn("%032x" % 0, ch._sessions)

    def test_replies_for_gone_pages_or_broken_ids(self):
        ch = pagehost.Channel()
        self.assertTrue(ch.push({"type": "reply", "id": pagehost.REPLY_PREFIX + "f" * 32 + ":1"}))   # page gone
        ch.poll(SID, 0)
        self.assertTrue(ch.push({"type": "reply", "id": pagehost.REPLY_PREFIX + SID + ":{bad"}))
        self.assertEqual(ch.poll(SID, 0), [])
        self.assertEqual(ch.incoming(SID, {"type": "x", "id": None}), {"type": "x", "id": None})
        self.assertEqual(ch.incoming(SID, ["not", "a", "dict"]), ["not", "a", "dict"])
        msg = ch.incoming(SID, {"type": "x", "id": {"nested": [1, "é"]}})
        ch.push({"type": "reply", "id": msg["id"]})
        self.assertEqual(ch.poll(SID, 0), [{"type": "reply", "id": {"nested": [1, "é"]}}])

    def test_push_without_pages_and_non_dict_messages(self):
        ch = pagehost.Channel()
        self.assertFalse(ch.push({"type": "status"}))
        self.assertFalse(ch.push("text"))
        self.assertFalse(ch.active())
        ch.poll(SID, 0)
        self.assertTrue(ch.active())
        ch.push("text")
        self.assertEqual(ch.poll(SID, 0), ["text"])

    def test_queue_is_bounded_oldest_first(self):
        ch = pagehost.Channel()
        ch.poll(SID, 0)
        for i in range(pagehost.QUEUE_MAX + 5):
            ch.push({"type": "s", "n": i})
        got = ch.poll(SID, 0)
        self.assertEqual((len(got), got[0]["n"]), (pagehost.QUEUE_MAX, 5))


class Handler:
    def __init__(self, path="/orca/message", headers=None, body=b"{}"):
        self.path, self.rfile, self.wfile = path, io.BytesIO(body), io.BytesIO()
        self.headers = {"Host": "127.0.0.1:8000", "X-Api-Key": "k", "X-Orca-Session": SID,
                        "Content-Type": "application/json", "Content-Length": str(len(body)), **(headers or {})}
        self.sent, self.status = {}, None

    def send_response(self, status):
        self.status = status

    def send_header(self, k, v):
        self.sent[k] = v

    def end_headers(self):
        pass


class PageHostEdges(unittest.TestCase):
    def test_handler_errors_are_logged_not_raised(self):
        logs = []

        def boom(message):
            raise RuntimeError("plugin bug")
        host = pagehost.PageHost(lambda: "", boom, lambda: "k", None, logs.append)
        h = Handler()
        host.handle(h, 8000)
        self.assertEqual(h.status, 500)   # a failure, so the browser page answers the message itself
        self.assertIn("plugin bug", logs[0])

    def test_no_key_configured_is_503_and_a_wrong_key_without_limiter_403(self):
        host = pagehost.PageHost(lambda: "", lambda m: None, lambda: None, None, lambda *a: None)
        h = Handler()
        host.handle(h, 8000)
        self.assertEqual(h.status, 503)   # the plugin's own key is unreadable: not the client's fault
        host.key = lambda: "other"
        h = Handler()
        host.handle(h, 8000)
        self.assertEqual(h.status, 403)

    def test_bad_content_length_and_type(self):
        for headers in ({"Content-Length": "abc"}, {"Content-Length": "-1"}, {"Content-Length": str(pagehost.BODY_MAX + 1)},
                        {"Content-Type": "text/plain"}, {"Content-Type": "application/json; charset=utf-8", "Content-Length": None}):
            h = Handler(headers=headers)
            self.assertIsNone(pagehost.PageHost._body(h), headers)
        h = Handler(headers={"Content-Type": "Application/JSON; charset=utf-8"})
        self.assertEqual(pagehost.PageHost._body(h), {})
        h = Handler(body=b"\xff\xfe")
        self.assertIsNone(pagehost.PageHost._body(h))
        h = Handler(body=b'{"a":', headers={"Content-Length": "50"})   # shorter than it says: the read ends early
        self.assertIsNone(pagehost.PageHost._body(h))

    def test_refusal_edges(self):
        base = {"Host": "127.0.0.1:8000"}
        self.assertIsNone(pagehost.refusal(base, 8000))
        self.assertIsNone(pagehost.refusal({"Host": " LOCALHOST:8000 "}, 8000))
        self.assertEqual(pagehost.refusal({}, 8000), (403, "host"))
        self.assertEqual(pagehost.refusal({"Host": "127.0.0.1:80001"}, 8000), (403, "host"))
        self.assertEqual(pagehost.refusal({**base, "Origin": "null"}, 8000), (403, "origin"))
        self.assertEqual(pagehost.refusal({**base, "Referer": "http://127.0.0.1:80001/"}, 8000), (403, "referer"))
        self.assertEqual(pagehost.refusal({**base, "Referer": "http://127.0.0.1:8000.evil/"}, 8000), (403, "referer"))
        self.assertIsNone(pagehost.refusal({**base, "Referer": "http://127.0.0.1:8000"}, 8000))
        self.assertEqual(pagehost.refusal({**base, "Sec-Fetch-Site": "none"}, 8000, post=True), (403, "site"))
        self.assertIsNone(pagehost.refusal({**base, "Sec-Fetch-Site": "None"}, 8000))
        self.assertEqual(pagehost.refusal({**base, "Sec-Fetch-Site": "same-site"}, 8000), (403, "site"))

    def test_nonce_is_fresh_and_on_every_script(self):
        html, csp = pagehost.page_with_nonce("<script>1</script><script type=module>2</script><scripts>")
        nonce = csp.split("'nonce-")[1].split("'")[0]
        self.assertEqual(html.count('nonce="%s"' % nonce), 2)
        self.assertNotEqual(pagehost.page_with_nonce("")[1], csp)

    def test_handles(self):
        self.assertTrue(pagehost.PageHost.handles("GET", "/?x=1"))
        self.assertFalse(pagehost.PageHost.handles("POST", "/"))
        self.assertFalse(pagehost.PageHost.handles("GET", "/orca/poll"))
        self.assertFalse(pagehost.PageHost.handles("HEAD", "/"))


# --- projectsync -----------------------------------------------------------------------------------


class ProjectsyncEdges(unittest.TestCase):
    def run_sync(self, printer, project, **kw):
        host = FakeHost(project, **{k: v for k, v in kw.items() if k != "begin"})
        if "begin" in kw:
            host.preset.filament.begin_update = kw["begin"]
        logs = []
        done, problems = ps.apply(ps.plan(printer, project), SimpleNamespace(host=host), log=logs.append)
        return host, done, problems, logs

    def test_transaction_error_other_than_colour_fails_the_slot(self):
        def begin(slot_number, name):
            raise RuntimeError("preset not compatible")
        host, done, problems, logs = self.run_sync([slot("PLA", "#FF0000")], [{"preset": "Generic PLA", "colour": "#FFFFFF"}],
                                                   begin=begin)
        self.assertEqual((done, problems), ([], [["slot_failed", 1]]))

    def test_colour_refused_in_transaction_without_preset_change(self):
        project = [{"preset": "Generic PLA", "colour": "#FFFFFF"}]
        host, done, problems, logs = self.run_sync([slot("PLA", "#FF0000", "Generic PLA")], project)
        self.assertEqual((done, problems), ([], [["colour_by_hand", None]]))
        self.assertEqual(host.calls, [])

    def test_route_present_no_preset_change(self):
        project = [{"preset": "Generic PLA", "colour": "#FFFFFF"}]
        host, done, problems, logs = self.run_sync([slot("PLA", "#FF0000", "Generic PLA")], project, slot_color=True)
        self.assertEqual((done, problems), ([[1, "Generic PLA"]], []))

    def test_nothing_to_change_and_no_name(self):
        project = [{"preset": "Generic PLA", "colour": "#FF0000"}, {"preset": "", "colour": ""}]
        host, done, problems, logs = self.run_sync(
            [slot("PLA", "#FF0000", "Generic PLA"), slot("", "#00FF00")], project)
        self.assertEqual((done, problems), ([], [["colour_by_hand", None]]))

    def test_colour_route_refused_after_preset_set(self):
        project = [{"preset": "Generic PLA", "colour": "#FFFFFF"}] * 2

        def refuse(n, colours):
            raise RuntimeError("no")
        host = FakeHost(project, slot_color=True)
        host.preset.filament.set_slot_color = refuse
        logs = []
        done, problems = ps.apply(ps.plan([slot("PETG", "#FF0000"), slot("PETG", "#00FF00")], project),
                                  SimpleNamespace(host=host), logs.append)
        self.assertEqual(done, [[1, "Generic PETG"], [2, "Generic PETG"]])
        self.assertEqual(problems, [["colour_by_hand", None]])

    def test_plan_edges(self):
        self.assertEqual(ps.plan([], []), {"steps": [], "count": 0, "add": 0})
        steps = ps.plan([{"type": "PLA"}], [])["steps"]            # "loaded" missing: loaded; no colour
        self.assertEqual((steps[0]["preset"], steps[0]["colour"]), ("Generic PLA", None))
        planned = ps.plan([slot("PLA", "#FF0000", "Mine")], [{}], available=["Generic PLA @System"])
        self.assertEqual(planned["steps"][0]["preset"], "Generic PLA @System")
        self.assertIsNone(ps.generic_preset("wood"))
        self.assertIsNone(ps.generic_preset("PLA", ["Other"]))

    def test_text_edges(self):
        self.assertEqual(ps.language(None), "en")
        self.assertEqual(ps.language("ZH_tw"), "zh-CN")
        self.assertEqual(ps.preset_label(None), "")
        self.assertEqual(ps.preset_label("@U1"), "@U1")
        self.assertEqual(ps.preset_label("_local/spooler/Spooler/eSUN PLA @U1", keep_printer=True), "eSUN PLA @U1")
        result = ps.summary([], [["slot_failed", 2], ["slot_failed", 2], ["add_slots", 1], ["add_slots", 1]], "pt_BR")
        self.assertEqual(result["severity"], "error")
        self.assertEqual(result["text"].count("2"), 1)



class InstallBundleCodexReview(unittest.TestCase):
    """Codex review 2026-12 (filmatch.install_bundle)."""

    def setUp(self):
        self.root = tempdir(self)
        self.filament = os.path.join(self.root, "user", "1", "_local", "b", "filament")
        os.makedirs(self.filament)

    @staticmethod
    def refuse(bundle):
        raise ValueError("refused")

    @unittest.skipIf(os.name == "nt" or (hasattr(os, "geteuid") and os.geteuid() == 0), "needs file modes")
    def test_an_unreadable_preset_is_never_removed(self):
        path = os.path.join(self.filament, "a.json")
        with open(path, "w") as f:
            f.write('{"name": "mine"}')
        os.chmod(path, 0)
        self.addCleanup(lambda: os.path.exists(path) and os.chmod(path, 0o600))
        with self.assertRaises(PermissionError):
            fm.install_bundle(self.root, ["1"], "b", "B", "1", {"a.json": {"name": "new"}}, self.refuse)
        os.chmod(path, 0o600)
        with open(path) as f:
            self.assertEqual(f.read(), '{"name": "mine"}')   # not replaced, not removed

    def test_file_names_stay_in_the_bundle(self):
        outside = os.path.join(self.root, "user", "victim.json")
        for name in ("../../../victim.json", outside, "sub/a.json", "sub\\a.json", "..", ".", ""):
            with self.assertRaises(ValueError, msg=name):
                fm.install_bundle(self.root, ["1"], "b", "B", "1", {name: {"name": "x"}}, lambda b: None)
        self.assertFalse(os.path.exists(outside))
        self.assertEqual(os.listdir(self.filament), [])


if __name__ == "__main__":
    unittest.main()
