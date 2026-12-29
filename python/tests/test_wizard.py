"""python/wizard.py: spec checks, when the guide opens (once, after ready(), on activation), its state file, the
page's messages, actions off the UI thread, and the companions step through mesh. The page itself runs in headless
Chrome in scripts/wizard.test.mjs."""

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import textwrap
import threading
import time
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
# OUI_PYTHON: run against another copy of the module (python/slim, see test_slim.py).
PYTHON = os.environ.get("OUI_PYTHON") or os.path.dirname(HERE)
sys.path.insert(0, PYTHON)

import mesh  # noqa: E402
import wizard  # noqa: E402


class FakeWindow:
    def __init__(self, html, kwargs):
        self.html, self.kwargs, self.posts, self.open = html, kwargs, [], True

    def post(self, message):
        self.posts.append(message)

    def close(self):
        if self.open:
            self.open = False
            self.kwargs["on_close"]()

    def is_open(self):
        return self.open

    def send(self, message):
        self.kwargs["on_message"]({"wizard": message})

    def wait_posts(self, n, timeout=5):
        deadline = time.monotonic() + timeout
        while len(self.posts) < n and time.monotonic() < deadline:
            time.sleep(0.005)
        return [p["wizard"] for p in self.posts]


class FakeUI:
    WINDOW_MODELESS = 7

    def __init__(self):
        self.windows = []
        self.threads = []

    def create_window(self, html, **kwargs):
        self.threads.append(threading.current_thread().name)
        self.windows.append(FakeWindow(html, kwargs))
        return self.windows[-1]


SPEC = {"id": "u1control", "version": 1, "title": "Set up U1 Control", "steps": [
    {"id": "welcome", "kind": "info", "title": "Welcome", "body": ["One.", "Two."]},
    {"id": "find", "kind": "scan", "title": "Find your U1", "action": "find", "save": "use_printer",
     "manual": {"label": "Address", "placeholder": "192.0.2.10"}},
    {"id": "test", "kind": "check", "title": "Connection", "action": "check", "optional": True},
    {"id": "allow", "kind": "permission", "title": "Network", "action": "allow", "button": "Allow the printer"},
    {"id": "presets", "kind": "form", "title": "Presets", "load": "load", "save": "save", "fields": [
        {"key": "pipeline", "kind": "switch", "label": "Add U1 print setup", "value": True},
        {"key": "mode", "kind": "select", "label": "Mode", "options": [{"value": "auto", "label": "Automagic"},
                                                                       {"value": "expert"}]},
        {"key": "name", "label": "Name", "required": True}, {"key": "port", "kind": "number", "label": "Port"}]},
    {"id": "friends", "kind": "companions", "title": "Companions", "needs": {"spooler": {"spool_source": 1}}},
    {"id": "done", "kind": "done", "title": "Done", "body": "Settings live in Settings."},
]}

ACTIONS = {name: (lambda args, name=name: {"ok": True, "text": name, "data": {"args": args}})
           for name in ("find", "use_printer", "check", "allow", "load", "save")}


def fresh_registry(test):
    saved = sys.modules.pop(mesh.REGISTRY, None)

    def restore():
        sys.modules.pop(mesh.REGISTRY, None)
        if saved is not None:
            sys.modules[mesh.REGISTRY] = saved
    test.addCleanup(restore)


class SpecTest(unittest.TestCase):
    def test_a_good_spec(self):
        out = wizard.validate(SPEC, ACTIONS)
        self.assertEqual([s["kind"] for s in out["steps"]], ["info", "scan", "check", "permission", "form",
                                                               "companions", "done"])
        self.assertEqual(out["steps"][0]["body"], "One.\n\nTwo.")
        self.assertEqual(out["steps"][4]["fields"][1]["options"][1], {"value": "expert", "label": "expert"})
        self.assertTrue(out["steps"][2]["optional"])

    def test_bad_specs_name_their_problem(self):
        step = {"id": "a", "kind": "info", "title": "A"}
        cases = [
            (None, "a guide"), ({"version": 1, "steps": []}, "a guide"), ({"version": 0, "steps": [step]}, "version"),
            ({"version": True, "steps": [step]}, "version"), ({"version": 1, "steps": [{"kind": "info"}]}, "an id"),
            ({"version": 1, "steps": [{**step, "id": "Bad"}]}, "an id"),
            ({"version": 1, "steps": [step, step]}, "twice"), ({"version": 1, "steps": [{**step, "kind": "x"}]}, "kind"),
            ({"version": 1, "steps": [{**step, "body": 5}]}, "text"),
            ({"version": 1, "steps": [{**step, "title": "x" * 3000}]}, "text"),
            ({"version": 1, "steps": [{**step, "kind": "check"}]}, "needs \"action\""),
            ({"version": 1, "steps": [{**step, "kind": "permission", "action": "nope"}]}, "no action"),
            ({"version": 1, "steps": [{**step, "kind": "form", "save": "save"}]}, "needs fields"),
            ({"version": 1, "steps": [{**step, "kind": "form", "save": "save", "fields": [{"key": "a"}, {"key": "a"}]}]},
             "own key"),
            ({"version": 1, "steps": [{**step, "kind": "form", "save": "save", "fields": [{"key": "a", "kind": "date"}]}]},
             "kind is one of"),
            ({"version": 1, "steps": [{**step, "kind": "form", "save": "save", "fields": [{"key": "a", "kind": "select"}]}]},
             "options"),
            ({"version": 1, "steps": [{**step, "kind": "scan", "action": "find", "save": "save", "manual": "x"}]},
             "manual"),
            ({"version": 1, "steps": [{**step, "kind": "companions", "ids": "spooler"}]}, "ids"),
            ({"version": 1, "steps": [{**step, "kind": "companions", "needs": []}]}, "needs"),
        ]
        for spec, words in cases:
            with self.assertRaises(wizard.SpecError) as caught:
                wizard.validate(spec, ACTIONS)
            self.assertIn(words, str(caught.exception), spec)
        wizard.validate({"version": 1, "steps": [{**step, "kind": "check", "action": "anything"}]})   # no action list

    def test_languages_and_words(self):
        self.assertEqual(wizard.language("pt_BR"), "pt-BR")
        self.assertEqual(wizard.language("zh-Hans"), "zh-CN")
        self.assertEqual(wizard.language(None), "en")
        self.assertEqual(wizard.language("ru-RU"), "ru")
        self.assertEqual(wizard.TEXT["ru"]["step"].format(n=1, m=3), "Шаг 1 из 3")
        self.assertEqual([wizard.language(t) for t in ("it", "it_IT", "it-CH")], ["it", "it", "it"])
        self.assertEqual(wizard.TEXT["it"]["step"].format(n=1, m=3), "Passo 1 di 3")
        self.assertIn('<html lang="it" ', wizard.html_for(wizard.validate(SPEC), "it_IT"))
        self.assertEqual([wizard.language(t) for t in ("fr", "fr_FR", "fr-CA")], ["fr", "fr", "fr"])
        self.assertEqual(wizard.TEXT["fr"]["step"].format(n=1, m=3), "Étape 1 sur 3")
        self.assertIn('<html lang="fr" ', wizard.html_for(wizard.validate(SPEC), "fr_FR"))
        for lang, words in wizard.TEXT.items():
            self.assertEqual(set(words), set(wizard.TEXT["en"]), lang)
            self.assertTrue(all(isinstance(v, str) and v.strip() for v in words.values()), lang)
            self.assertIn("{n}", words["step"])
            self.assertIn("{m}", words["step"])
        self.assertTrue(set(mesh.STATE_TEXT) - {"absent", "stopped", "incompatible"} <= set(wizard.TEXT["en"]))

    def test_the_page_carries_the_spec_and_cannot_be_ended_by_its_text(self):
        spec = wizard.validate({**SPEC, "title": "</script><script>alert(1)</script> & co"}, ACTIONS)
        html = wizard.html_for(spec, "de", "dark")
        self.assertIn('class="dark"', html)
        self.assertEqual(html.count("</script>"), 1)
        boot = re.search(r"var B=(.*?),S=B", html).group(1)
        self.assertEqual(json.loads(boot)["spec"]["title"], spec["title"])
        self.assertEqual(json.loads(boot)["text"]["next"], "Weiter")
        self.assertIn("default-src 'none'", html)
        self.assertIn('class="light"', wizard.html_for(spec, "xx", "anything"))
        auto = wizard.html_for(spec, "en", "auto")   # OrcaSlicer's dark mode followed through prefers-color-scheme
        self.assertIn('class="auto"', auto)
        self.assertIn("@media (prefers-color-scheme:dark){.auto{", auto)


class WizardTest(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.dir, True)
        self.state = os.path.join(self.dir, "store", "wizard.json")
        self.ui = FakeUI()
        self.logs = []
        self.w = wizard.Wizard(SPEC, self.ui, self.state, ACTIONS, log=self.logs.append)

    def test_opens_once_after_ready_on_activation(self):
        thread = self.w.activate(delay=0)
        time.sleep(0.05)
        self.assertEqual(self.ui.windows, [])   # not before ready()
        self.w.ready()
        thread.join(5)
        self.assertEqual(len(self.ui.windows), 1)
        win = self.ui.windows[0]
        self.assertEqual((win.kwargs["title"], win.kwargs["style"], win.kwargs["width"]), ("Set up U1 Control", 7, 640))
        self.assertNotEqual(self.ui.threads[0], threading.main_thread().name)   # opened from its own thread
        self.assertFalse(self.w.open())   # already open
        win.send({"op": "finish"})
        self.assertFalse(win.open)
        self.assertEqual({k: v for k, v in self.w.state().items() if k != "at"}, {"done": True, "skipped": False, "version": 1})
        self.w.activate(delay=0).join(5)
        self.assertEqual(len(self.ui.windows), 1)   # shown once
        self.assertTrue(self.w.open())               # re-run from Plugins > Run or Settings
        self.assertEqual(len(self.ui.windows), 2)

    def test_closing_or_skipping_counts_as_skipped_and_a_new_version_shows_again(self):
        self.w.ready()
        self.w.open()
        self.ui.windows[0].close()
        self.assertTrue(self.w.state()["skipped"])
        self.assertFalse(self.w.should_show())
        self.w.open()
        self.ui.windows[1].send({"op": "skip"})
        self.assertTrue(self.w.state()["skipped"])
        newer = wizard.Wizard({**SPEC, "version": 2}, self.ui, self.state, ACTIONS)
        self.assertTrue(newer.should_show())

    def test_a_finished_guide_reopened_and_closed_stays_finished(self):
        # FND-002: closing (or skipping) a re-run of a finished guide stored done: false and told the mesh so.
        published = []

        class Mesh:
            def update(self, **fields):
                published.append(fields)
        w = wizard.Wizard(SPEC, self.ui, self.state, ACTIONS, mesh=Mesh(), log=self.logs.append)
        w.ready()
        w.open()
        self.ui.windows[0].send({"op": "finish"})
        for leave in (lambda win: win.close(), lambda win: win.send({"op": "skip"})):
            w.open()
            leave(self.ui.windows[-1])
            self.assertEqual({k: v for k, v in w.state().items() if k != "at"}, {"done": True, "skipped": False, "version": 1})
        self.assertEqual(published, [{"wizard": {"done": True, "version": 1}}])
        newer = wizard.Wizard({**SPEC, "version": 2}, self.ui, self.state, ACTIONS)   # a new version may still be skipped
        newer.ready()
        newer.open()
        self.ui.windows[-1].send({"op": "skip"})
        self.assertEqual((newer.state()["done"], newer.state()["skipped"]), (False, True))

    def test_needs_setup_and_never_ready(self):
        self.w.ready()
        self.w.activate(needs_setup=lambda: False, delay=0).join(5)
        self.assertEqual(self.ui.windows, [])
        self.w.activate(needs_setup=lambda: 1 / 0, delay=0).join(5)
        self.assertIn("ZeroDivisionError", self.logs[-1])
        late = wizard.Wizard(SPEC, self.ui, self.state, ACTIONS, log=self.logs.append)
        late.activate(wait=0.01, delay=0).join(5)
        self.assertIn("never became ready", self.logs[-1])

    def test_nothing_is_written_before_ready(self):
        self.w.open()   # a plugin that opens it before ready(): the guide shows, the state is not saved
        self.ui.windows[0].send({"op": "finish"})
        self.assertFalse(os.path.exists(os.path.dirname(self.state)))
        self.assertIn("before ready", self.logs[-1])

    def test_state_file_edges(self):
        self.w.ready()
        os.makedirs(os.path.dirname(self.state))
        for content in ("not json", "[]"):
            with open(self.state, "w") as f:
                f.write(content)
            self.assertEqual(self.w.state(), {})
            self.assertTrue(self.w.should_show())
        blocked = os.path.join(self.dir, "file")
        with open(blocked, "w") as f:
            f.write("")
        w = wizard.Wizard(SPEC, self.ui, os.path.join(blocked, "wizard.json"), ACTIONS, log=self.logs.append)
        w.ready()
        self.assertFalse(w._record(done=True))
        self.assertIn("not saved", self.logs[-1])
        self.assertFalse(wizard.Wizard(SPEC, self.ui, "", ACTIONS)._record(done=True))
        self.assertEqual([n for n in os.listdir(os.path.dirname(self.state)) if n.endswith(".tmp")], [])

    def test_actions_run_off_the_ui_thread_and_answer_the_page(self):
        seen = []

        def find(args):
            seen.append(threading.current_thread().name)
            return {"ok": True, "data": {"items": [{"id": "1", "label": "U1"}]}}
        w = wizard.Wizard(SPEC, self.ui, self.state, {**ACTIONS, "find": find, "check": lambda a: 1 / 0,
                                                      "allow": lambda a: None, "load": lambda a: {"data": {"x": print}}})
        w.open()
        win = self.ui.windows[0]
        win.send({"op": "run", "name": "find", "args": {"a": 1}, "id": 1})
        win.send({"op": "run", "name": "check", "id": 2})
        win.send({"op": "run", "name": "allow", "id": 3})
        win.send({"op": "run", "name": "load", "id": 4, "args": "not a dict"})
        win.send({"op": "run", "name": "not_in_spec", "id": 5})
        win.send({"op": "unknown"})
        self.ui.windows[0].kwargs["on_message"]("not a dict")
        posts = {p["id"]: p for p in win.wait_posts(4)}
        self.assertEqual(sorted(posts), [1, 2, 3, 4])
        self.assertEqual(posts[1]["data"]["items"][0]["label"], "U1")
        self.assertTrue(posts[1]["ok"])
        self.assertEqual((posts[2]["ok"], posts[2]["text"]), (False, "division by zero"))
        self.assertEqual((posts[3]["ok"], posts[3]["data"]), (False, {}))
        self.assertFalse(posts[4]["ok"])   # data the page can't read
        self.assertEqual(seen and seen[0], "wizard-action")

    def test_a_form_link_answer_reaches_the_page_whole_and_stays_out_of_the_log(self):
        link = {"url": "https://example.com/login?t=secret", "open": "Open", "copy": "Copy", "copied": "Copied", "manual": "Copy by hand"}
        seen = []

        def go(args):
            seen.append(args)
            return {"ok": True, "text": "Opened", "data": {"link": link}}
        spec = {**SPEC, "steps": [{**SPEC["steps"][4], "action": "link"}]}
        self.assertEqual(wizard.validate(spec, {**ACTIONS, "link": go})["steps"][0]["action"], "link")
        w = wizard.Wizard(spec, self.ui, self.state, {**ACTIONS, "link": go}, log=self.logs.append)
        w.open()
        win = self.ui.windows[0]
        win.send({"op": "run", "name": "link", "args": {}, "id": 1})
        post = win.wait_posts(1)[0]
        self.assertEqual((post["ok"], post["text"], post["data"]), (True, "Opened", {"link": link}))
        self.assertEqual(seen, [{}])
        self.assertNotIn("secret", "".join(self.logs))

    def test_before_runs_on_the_calling_thread_and_can_stop_the_action(self):
        """before: {name: function(args)} on the thread that delivers the page's message (OrcaSlicer's UI thread, the
        only one where it can ask for a permission), then the action on its worker. Raising stops the action and the
        page gets the error, so it can offer to try again."""
        seen, ran = [], []

        def before(args):
            seen.append((threading.current_thread().name, args))
            if args.get("refuse"):
                raise PermissionError("Not allowed in OrcaSlicer")

        def find(args):
            ran.append(threading.current_thread().name)
            return {"ok": True, "data": {"items": []}}
        w = wizard.Wizard(SPEC, self.ui, self.state, {**ACTIONS, "find": find}, before={"find": before})
        w.open()
        win = self.ui.windows[0]
        win.send({"op": "run", "name": "find", "args": {"refuse": True}, "id": 1})
        win.send({"op": "run", "name": "find", "args": {}, "id": 2})
        posts = {p["id"]: p for p in win.wait_posts(2)}
        self.assertEqual((posts[1]["ok"], posts[1]["text"]), (False, "Not allowed in OrcaSlicer"))
        self.assertTrue(posts[2]["ok"])
        here = threading.current_thread().name
        self.assertEqual(seen, [(here, {"refuse": True}), (here, {})])
        self.assertEqual(ran, ["wizard-action"])

    def test_before_must_name_an_action(self):
        with self.assertRaises(ValueError):
            wizard.Wizard(SPEC, self.ui, self.state, ACTIONS, before={"nope": lambda a: None})

    def test_window_errors_are_logged(self):
        class Broken(FakeWindow):
            def post(self, message):
                raise RuntimeError("closed")

            def close(self):
                raise RuntimeError("gone")

            def is_open(self):
                raise RuntimeError("?")
        ui = FakeUI()
        ui.create_window = lambda html, **kw: Broken(html, kw)
        w = wizard.Wizard(SPEC, ui, self.state, ACTIONS, log=self.logs.append)
        w.open()
        self.assertTrue(w.open())   # is_open failing reads as closed
        w._post({"op": "x"})
        w.close()
        self.assertTrue(any("post failed" in x for x in self.logs) and any("close failed" in x for x in self.logs))
        w.window = None
        w._post({"op": "x"})
        w.close()

    def test_a_host_without_modeless_windows(self):
        ui = FakeUI()
        del FakeUI.WINDOW_MODELESS
        try:
            wizard.Wizard(SPEC, ui, self.state, ACTIONS).open()
        finally:
            FakeUI.WINDOW_MODELESS = 7
        self.assertNotIn("style", ui.windows[0].kwargs)


class CompanionStepTest(unittest.TestCase):
    def setUp(self):
        fresh_registry(self)
        self.dir = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.dir, True)
        self.ui = FakeUI()
        self.m = mesh.Mesh("u1control", "U1 Control", "0.32.0", root=self.dir)
        self.spooler = mesh.Mesh("spooler", "Spooler", "0.40.0")
        self.spooler.join(caps={"spool_source": {"v": 1}}, page={"kind": "tab", "window": True})
        self.w = wizard.Wizard(SPEC, self.ui, os.path.join(self.dir, "wizard.json"), ACTIONS, mesh=self.m)

    def test_rows_open_and_done_is_published(self):
        self.m.join(wizard={"done": False, "version": 1})
        self.w.ready()
        self.w.open()
        win = self.ui.windows[0]
        win.send({"op": "companions", "step": "friends"})
        rows = win.wait_posts(1)[0]["rows"]
        self.assertEqual([(r["id"], r["state"], r["open"]) for r in rows],
                         [("spooler", "running", "window"), ("kobracontrol", "absent", None)])
        win.send({"op": "open_companion", "id": "spooler"})
        self.assertEqual(win.posts[-1]["wizard"], {"op": "opened", "id": "spooler", "ok": True})
        self.assertEqual(self.spooler.drain_inbox()[0]["action"], "open_window")
        win.send({"op": "open_companion", "id": "embedder"})
        self.assertFalse(win.posts[-1]["wizard"]["ok"])
        win.send({"op": "finish"})
        self.assertEqual(self.spooler.peer("u1control").wizard, {"done": True, "version": 1})

    def test_links_open_in_the_system_browser_only_for_the_listing_or_a_local_page(self):
        """OrcaSlicer loads a link in the guide's own window: Open and Get ask the plugin, which opens the browser."""
        opened, logged = [], []
        w = wizard.Wizard(SPEC, self.ui, os.path.join(self.dir, "w3.json"), ACTIONS, mesh=self.m,
                          open_url=opened.append, log=logged.append)
        w.open()
        win = self.ui.windows[-1]
        for url in ("https://cloud.orcaslicer.com/p/59c786285255", "http://127.0.0.1:7125/", "http://localhost/x",
                    "https://evil.example/", "http://127.0.0.1.evil.example/", "file:///etc/passwd",
                    "https://cloud.orcaslicer.com/p/x y", 7):
            win.send({"op": "open_url", "url": url})
        self.assertEqual(opened, ["https://cloud.orcaslicer.com/p/59c786285255", "http://127.0.0.1:7125/", "http://localhost/x"])
        failing = wizard.Wizard(SPEC, self.ui, os.path.join(self.dir, "w4.json"), ACTIONS,
                                open_url=lambda url: 1 / 0, log=logged.append)
        failing.open()
        self.ui.windows[-1].send({"op": "open_url", "url": "http://127.0.0.1:7125/"})
        self.assertTrue(any("not opened (ZeroDivisionError" in line for line in logged))
        self.assertEqual(self.ui.windows[-1].posts[-1]["wizard"], {"op": "unopened", "url": "http://127.0.0.1:7125/"})
        win.send({"op": "open_url", "url": "https://cloud.orcaslicer.com/p/a\x00b"})   # control characters: refused
        self.assertEqual(len(opened), 3)

    def test_the_page_says_its_language(self):
        self.assertIn('<html lang="ru" ', wizard.html_for(wizard.validate(SPEC), "ru_RU"))
        self.assertIn('<html lang="pt-BR" ', wizard.html_for(wizard.validate(SPEC), "pt"))
        self.assertIn('<html lang="en" ', wizard.html_for(wizard.validate(SPEC), "nl"))

    def test_the_companions_panel_on_its_own(self):
        """U1 Control's page has no room for OuiCompanions: the panel shows the companions step alone, records nothing."""
        self.m.join()
        self.w.ready()
        self.assertTrue(self.w.open_companions("Works with"))
        win = self.ui.windows[0]
        self.assertEqual(win.kwargs["title"], "Works with")
        boot = json.loads(re.search(r"var B=(.*?),S=B", win.html).group(1))
        self.assertEqual((boot["spec"]["panel"], [s["id"] for s in boot["spec"]["steps"]]), (True, ["friends"]))
        self.assertFalse(self.w.open_companions())   # already open
        self.assertFalse(self.w.open())
        win.send({"op": "companions", "step": "friends"})
        self.assertEqual(win.wait_posts(1)[0]["rows"][0]["id"], "spooler")
        win.send({"op": "close"})
        self.assertFalse(win.open)
        self.assertEqual(self.w.state(), {})          # neither done nor skipped
        self.assertTrue(self.w.open_companions())
        self.ui.windows[-1].close()                    # the window's own close button: still nothing recorded
        self.assertEqual(self.w.state(), {})
        self.assertTrue(self.w.open())                # the guide itself still opens and records
        self.ui.windows[-1].close()
        self.assertTrue(self.w.state()["skipped"])
        plain = wizard.Wizard({"id": "x", "version": 1, "steps": [{"id": "a", "kind": "info"}]}, self.ui, "", {})
        self.assertFalse(plain.open_companions())     # no companions step
        self.assertEqual(self.ui.windows[-1].kwargs["title"], "Set up U1 Control")

    def test_without_a_mesh_or_a_join(self):
        self.w.ready()
        self.w.open()
        win = self.ui.windows[0]
        win.send({"op": "companions", "step": "welcome"})   # not a companions step: no rows
        self.assertEqual(win.wait_posts(1)[0]["rows"], [])
        win.send({"op": "finish"})                           # mesh not joined: logged, state still saved
        self.assertTrue(self.w.state()["done"])
        broken = wizard.Wizard(SPEC, self.ui, os.path.join(self.dir, "w2.json"), ACTIONS, mesh=self.m, log=print)
        self.m.join()
        self.m.companions = lambda *a: 1 / 0
        broken.open()
        self.ui.windows[-1].send({"op": "companions", "step": "friends"})
        self.assertEqual(self.ui.windows[-1].wait_posts(1)[0]["rows"], [])
        self.m.send = lambda *a: (_ for _ in ()).throw(ValueError("bad"))
        self.ui.windows[-1].send({"op": "open_companion", "id": "spooler"})
        self.assertFalse(self.ui.windows[-1].posts[-1]["wizard"]["ok"])


AUDIT = """
import json, os, sys, time
sys.path.insert(0, sys.argv[1])
state = sys.argv[2]
events = []
def hook(event, args):
    if event == "open":
        events.append(["open", args[0] if isinstance(args[0], str) else type(args[0]).__name__, str(args[1]), args[2]])
    elif event in ("tempfile.mkstemp", "os.fdopen", "subprocess.Popen", "socket.connect", "os.replace", "os.mkdir"):
        events.append([event, str(args[0]), "", 0])
import wizard
sys.addaudithook(hook)
class W:
    def __init__(s, kw): s.kw = kw
    def post(s, m): pass
    def close(s): s.kw["on_close"]()
    def is_open(s): return True
class UI:
    def create_window(s, html, **kw): return W(kw)
spec = {"id": "x", "version": 1, "title": "X", "steps": [{"id": "a", "kind": "info", "title": "A"}]}
w = wizard.Wizard(spec, UI(), state)
t = w.activate(wait=0.2, delay=0)
w.open(); w.window.kw["on_message"]({"wizard": {"op": "finish"}})
t.join()
before = list(events)
w.ready()
w.open(); w.window.kw["on_message"]({"wizard": {"op": "finish"}})
print(json.dumps({"before": before, "after": events[len(before):]}))
"""


class AuditTest(unittest.TestCase):
    def test_no_write_before_ready_and_every_open_by_path(self):
        d = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, d, True)
        state = os.path.join(d, "plugin_data", "wizard.json")
        out = subprocess.run([sys.executable, "-c", textwrap.dedent(AUDIT), PYTHON, state], capture_output=True,
                             text=True, timeout=60)
        self.assertEqual(out.returncode, 0, out.stderr)
        result = json.loads(out.stdout)

        def writes(events):
            return [e for e in events if e[0] != "open" or any(c in e[2] for c in "wa+x") or (e[3] or 0) & 0o3]
        self.assertEqual(writes(result["before"]), [])
        self.assertTrue(writes(result["after"]))
        for e in result["before"] + result["after"]:
            self.assertNotIn(e[0], ("tempfile.mkstemp", "os.fdopen", "subprocess.Popen", "socket.connect"))
            if e[0] == "open":
                self.assertNotEqual(e[1], "int")
                self.assertTrue(e[1].startswith(d), e)


ART = os.path.join(os.path.dirname(PYTHON) if os.path.basename(PYTHON) == "slim" else PYTHON, "..", "assets", "toolhead")


class ToolheadArtTest(unittest.TestCase):
    """The toolhead art in the guide's window: heads on a step, or from a check or scan action's answer."""

    def test_art_is_read_by_path_and_missing_art_is_none(self):
        art = wizard.toolhead_art(ART)
        self.assertEqual(sorted(art), ["dark", "light", "mask"])
        self.assertTrue(all(v.startswith("data:image/webp;base64,") for v in art.values()))
        d = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, d, True)
        self.assertIsNone(wizard.toolhead_art(d))
        self.assertIsNone(wizard.toolhead_art(""))

    def test_heads_on_a_step(self):
        spec = {"id": "x", "version": 1, "steps": [
            {"id": "a", "kind": "info", "heads": [{"colour": "#C12E1F", "label": "T1"}, {"colour": None, "label": "T2"}]}]}
        out = wizard.validate(spec)
        self.assertEqual(out["steps"][0]["heads"], [{"colour": "#C12E1F", "label": "T1"}, {"colour": "", "label": "T2"}])
        for bad in ("x", [{"colour": 5}], [{"label": "x" * 3000}], [{}] * 33):
            with self.assertRaises(wizard.SpecError):
                wizard.validate({**spec, "steps": [{**spec["steps"][0], "heads": bad}]})
        html = wizard.html_for(out, "en", "light", wizard.toolhead_art(ART))
        self.assertIn("data:image/webp;base64,", html)
        self.assertIn(".th{background-image:url(data:image/webp", html)
        self.assertNotIn("data:image/webp", wizard.html_for(out, "en", "light"))   # no art given: none in the page

    def test_the_wizard_passes_its_art_to_the_page(self):
        ui = FakeUI()
        d = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, d, True)
        w = wizard.Wizard(SPEC, ui, os.path.join(d, "w.json"), ACTIONS, art=wizard.toolhead_art(ART), theme="auto")
        w.open()
        self.assertIn("data:image/webp;base64,", ui.windows[0].html)
        self.assertIn("@media (prefers-color-scheme:dark){.auto .th{", ui.windows[0].html)



class CodexReviewTest(unittest.TestCase):
    """Codex review 2026-12 (wizard.py)."""

    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.dir, True)
        self.ui = FakeUI()

    def test_an_old_action_never_answers_a_reopened_window(self):
        gate = threading.Event()
        w = wizard.Wizard(SPEC, self.ui, os.path.join(self.dir, "wizard.json"),
                          {**ACTIONS, "find": lambda a: gate.wait(5) and {"ok": True}})
        w.open()
        old = self.ui.windows[0]
        old.send({"op": "run", "name": "find", "id": 1})
        old.close()
        w.open()
        new = self.ui.windows[1]
        gate.set()
        time.sleep(0.2)
        self.assertEqual([p for p in new.posts if p["wizard"].get("op") == "result"], [])

    def test_every_companion_state_has_words_in_every_language(self):
        for lang, words in wizard.TEXT.items():
            self.assertEqual(set(mesh.STATE_TEXT) - set(words), set(), lang)


class ReviewRound3Test(unittest.TestCase):
    """Review round 3: the plugin closing the guide (on_unload, OrcaSlicer quitting) is not a skip; a refused replace
    of the state file (Windows, another window reading it) is tried again."""

    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.dir, True)
        self.state = os.path.join(self.dir, "wizard.json")
        self.ui = FakeUI()
        self.w = wizard.Wizard(SPEC, self.ui, self.state, ACTIONS)
        self.w.ready()

    def test_closed_by_the_plugin_is_not_skipped(self):
        self.w.open()
        self.w.close()
        self.assertFalse(self.ui.windows[0].open)
        self.assertEqual(self.w.state(), {})
        self.assertTrue(self.w.should_show())
        self.w.open()   # the user's own close button still skips
        self.ui.windows[1].close()
        self.assertTrue(self.w.state()["skipped"])

    def test_unloading_cancels_a_pending_activation(self):
        # Review round 4: close() (on_unload) before ready() or during the opening delay opens nothing afterwards.
        # setUp's wizard is ready already, so the "before ready()" half needs one that is not (else delay=0 races close()).
        self.w = wizard.Wizard(SPEC, self.ui, self.state, ACTIONS)
        waiting = self.w.activate(delay=0)
        self.w.close()
        waiting.join(2)
        self.assertFalse(waiting.is_alive())   # not held for the 300 s ready wait
        self.w.ready()
        delayed = self.w.activate(delay=5)
        time.sleep(0.05)
        self.w.close()
        delayed.join(2)
        self.assertFalse(delayed.is_alive())
        self.assertEqual(self.ui.windows, [])
        self.assertTrue(self.w.open())   # the user's own Run still opens it

    def test_unloading_while_the_window_is_being_made_closes_only_that_window(self):
        self.w.ready()
        create = self.ui.create_window

        def racing(html, **kwargs):   # on_unload runs while OrcaSlicer makes the window
            window = create(html, **kwargs)
            self.w.close()
            return window
        self.ui.create_window = racing
        self.w.activate(delay=0).join(5)
        self.assertEqual(len(self.ui.windows), 1)
        self.assertFalse(self.ui.windows[0].open)
        self.assertEqual(self.w.state(), {})   # not a skip
        # two activations: the first is replaced, so only one window opens
        self.ui.create_window = create
        first, second = self.w.activate(delay=0.2), self.w.activate(delay=0.2)
        first.join(5)
        second.join(5)
        self.assertEqual(len(self.ui.windows), 2)

    def test_a_refused_replace_is_tried_again(self):
        from unittest import mock
        real, calls = os.replace, []

        def flaky(src, dst):
            calls.append(dst)
            if len(calls) == 1:
                raise PermissionError(13, "in use")
            return real(src, dst)
        self.w.open()
        with mock.patch.object(wizard.os, "replace", flaky), mock.patch.object(wizard.os, "name", "nt"), mock.patch.object(wizard.time, "sleep"):
            self.ui.windows[0].send({"op": "finish"})
        self.assertEqual(len(calls), 2)
        self.assertTrue(self.w.state()["done"])


if __name__ == "__main__":
    unittest.main()
