"""python/mesh.py: the registry, the mailbox, the leader-written legacy presence, and the audit
rules (no write before ready(), every file opened by path). Two OrcaSlicer windows are two real processes here."""

import importlib.util
import json
import os
import shutil
import subprocess
import sys
import tempfile
import textwrap
import threading
import time
import unittest
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
# OUI_PYTHON: run against another copy of the module (python/slim, see test_slim.py).
PYTHON = os.environ.get("OUI_PYTHON") or os.path.dirname(HERE)
sys.path.insert(0, PYTHON)

import mesh  # noqa: E402


class Clock:
    def __init__(self, t=1000.0):
        self.t = t

    def __call__(self):
        return self.t


def fresh_registry(test):
    """Each test gets an empty registry, as a new OrcaSlicer would."""
    saved = sys.modules.pop(mesh.REGISTRY, None)

    def restore():
        sys.modules.pop(mesh.REGISTRY, None)
        if saved is not None:
            sys.modules[mesh.REGISTRY] = saved
    test.addCleanup(restore)


def tempdir(test):
    path = tempfile.mkdtemp()
    test.addCleanup(shutil.rmtree, path, True)
    return path


def run_child(code, *args, timeout=60):
    """A second OrcaSlicer process: runs `code` with python/ on its path."""
    out = subprocess.run([sys.executable, "-c", textwrap.dedent(code), PYTHON, *args], capture_output=True,
                         text=True, timeout=timeout)
    if out.returncode:
        raise AssertionError(out.stderr)
    return out.stdout


class RegistryTest(unittest.TestCase):
    def setUp(self):
        fresh_registry(self)
        self.clock = Clock()
        self.spooler = mesh.Mesh("spooler", "Spooler", "0.40.0", clock=self.clock)
        self.u1 = mesh.Mesh("u1control", "U1 Control", "0.32.0", clock=self.clock)

    def test_ids_are_fixed_lower_case_names(self):
        for bad in ("Spooler", "cloud_plugin-1a2b", "x", "", None, "a" * 40):
            with self.assertRaises(ValueError):
                mesh.Mesh(bad, "X", "1")

    def test_a_joined_plugin_is_seen_exactly_with_its_data(self):
        self.assertIsNone(self.u1.peer("spooler"))
        self.spooler.join(caps={"spool_source": {"v": 1, "origin": "http://192.0.2.5:7912", "gen": 3}},
                          page={"kind": "tab", "window": True}, wizard={"done": True, "version": 1})
        peer = self.u1.peer("spooler")
        self.assertEqual((peer.state, peer.source, peer.version, peer.name), ("running", "memory", "0.40.0", "Spooler"))
        self.assertTrue(peer.running)
        self.assertEqual(peer.cap("spool_source")["gen"], 3)
        self.assertEqual(peer.text, "Spooler is running in this OrcaSlicer.")
        self.assertEqual([p.id for p in self.u1.peers()], ["spooler"])
        self.assertEqual(self.spooler.peers(), [])

    def test_only_plain_data_is_published(self):
        self.spooler.join()
        for bad in ({"spool_source": {"v": 1, "read": lambda: 1}}, {"x": object()}, {"x": float("nan")}, {1: {"v": 1}}):
            with self.assertRaises((TypeError, ValueError)):
                self.spooler.update(caps=bad)
        with self.assertRaises(ValueError):
            self.spooler.update(caps={}, colour="red")
        with self.assertRaises(RuntimeError):
            self.u1.update(caps={})

    def test_entries_are_snapshots(self):
        caps = {"spool_source": {"v": 1, "rows": [{"id": 1}]}}
        self.spooler.join(caps=caps)
        caps["spool_source"]["rows"].append({"id": 2})   # the publisher's own dict changing later
        table = sys.modules[mesh.REGISTRY].entries
        got = self.u1.entry("spooler")
        got["caps"]["spool_source"]["rows"].clear()        # a reader changing its copy
        self.spooler.update(caps={"spool_source": {"v": 1, "rows": []}})
        self.assertEqual(table["spooler"]["caps"]["spool_source"]["rows"], [{"id": 1}])   # the old table is untouched
        self.assertEqual(self.u1.peer("spooler").cap("spool_source")["rows"], [])

    def test_stale_then_touch_and_leave(self):
        self.spooler.join()
        self.clock.t += mesh.STALE + 1
        self.assertEqual(self.u1.peer("spooler").state, "stale")
        self.assertEqual(self.u1.peer("spooler").text, "Spooler stopped answering.")
        self.spooler.touch()
        self.assertEqual(self.u1.peer("spooler").state, "running")
        self.spooler.leave()
        self.assertIsNone(self.u1.peer("spooler"))
        self.spooler.touch()   # after leaving: nothing comes back
        self.assertIsNone(self.u1.entry("spooler"))

    def test_a_reload_replaces_the_entry_and_the_old_handle_cannot_remove_it(self):
        old = self.spooler
        old.join()
        new = mesh.Mesh("spooler", "Spooler", "0.40.1", clock=self.clock)
        new.join()
        self.assertNotEqual(old.session, new.session)
        old.leave()   # an unload that comes late must not remove the new load's entry
        self.assertEqual(self.u1.peer("spooler").version, "0.40.1")

    def test_versions_and_capabilities(self):
        self.spooler.join(caps={"spool_source": {"v": 2}, "spool_source@1": {"v": 1, "gen": 1}, "profiles": {"v": 1},
                                "slot_links": {"v": 3}, "bad": "x"})
        peer = self.u1.peer("spooler")
        self.assertEqual(peer.cap("spool_source", 2), {"v": 2})
        self.assertEqual(peer.cap("spool_source", 1)["gen"], 1)
        self.assertEqual(peer.cap_state("profiles"), "ok")
        self.assertEqual(peer.cap_state("slot_links"), "newer")
        self.assertEqual(peer.cap_state("print_history"), "update")
        self.assertEqual(peer.cap_state("bad"), "update")
        self.assertIsNone(peer.cap("bad"))
        reg = sys.modules[mesh.REGISTRY]
        with reg.lock:
            reg.entries = {**reg.entries, "future": {**reg.entries["spooler"], "id": "future", "mesh": 2},
                           "broken": {**reg.entries["spooler"], "id": "broken", "mesh": "x"}}
        self.assertEqual(self.u1.peer("future").state, "newer")
        self.assertEqual(self.u1.peer("broken").state, "incompatible")

    def test_an_update_racing_leave_does_not_bring_the_entry_back(self):
        """A worker's update() passed its joined check when leave() ran: the entry stays gone."""
        self.spooler.join()
        real, raced = mesh._registry, []

        def registry():
            if not raced:
                raced.append(1)
                with mock.patch.object(mesh, "_registry", real):
                    self.spooler.leave()
            return real()
        with mock.patch.object(mesh, "_registry", registry):
            self.spooler.update(state="busy")
        self.assertNotIn("spooler", sys.modules[mesh.REGISTRY].entries)

    def test_an_unloaded_instance_does_not_overwrite_the_reloaded_one(self):
        old = mesh.Mesh("spooler", "Spooler", "0.40.0", clock=self.clock)
        old.join(state="ready")
        new = mesh.Mesh("spooler", "Spooler", "0.41.0", clock=self.clock)
        new.join(state="ready")
        old.update(state="busy")      # the old instance's worker, before its leave()
        entry = sys.modules[mesh.REGISTRY].entries["spooler"]
        self.assertEqual((entry["session"], entry["state"], entry["version"]), (new.session, "ready", "0.41.0"))
        old.leave()
        self.assertIn("spooler", sys.modules[mesh.REGISTRY].entries)
        new.leave()
        old._joined, old._left = True, False   # the old worker still thinks it is joined
        old.update(state="busy")
        self.assertNotIn("spooler", sys.modules[mesh.REGISTRY].entries)
        with self.assertRaises(TypeError):
            new.join(caps={"f": print})   # a bad argument publishes nothing and leaves it unjoined
        self.assertFalse(new._joined)

    def test_the_registry_outlives_the_plugin_that_made_it(self):
        """OrcaSlicer's unload sweep removes a plugin's modules; the registry (no __file__) and its data stay, and
        another vendored copy of mesh.py, possibly older or newer, reads them."""
        self.spooler.join(caps={"profiles": {"v": 1}})
        reg = sys.modules[mesh.REGISTRY]
        self.assertFalse(hasattr(reg, "__file__") or hasattr(reg, "__path__"))
        spec = importlib.util.spec_from_file_location("kobracontrol_mesh_copy", os.path.join(PYTHON, "mesh.py"))
        other = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(other)
        self.assertIs(sys.modules[mesh.REGISTRY], reg)
        kobra = other.Mesh("kobracontrol", "Kobra Control", "0.24.0")
        self.assertEqual(kobra.peer("spooler").cap("profiles"), {"v": 1})
        del other   # the creating copy "unloads"
        self.assertEqual(self.u1.peer("spooler").cap("profiles"), {"v": 1})

    def test_two_plugins_making_the_registry_at_once_share_one(self):
        import threading
        sys.modules.pop(mesh.REGISTRY, None)
        regs = []
        threads = [threading.Thread(target=lambda: regs.append(mesh._registry())) for _ in range(8)]
        for t in threads:
            t.start()
        for t in threads:
            t.join()
        self.assertEqual(len({id(r) for r in regs}), 1)
        self.assertEqual(len({id(r.lock) for r in regs}), 1)


class MalformedEntryTest(unittest.TestCase):
    def setUp(self):
        fresh_registry(self)
        self.u1 = mesh.Mesh("u1control", "U1 Control", "1")
        self.u1.join()

    def test_fields_of_the_wrong_shape_read_as_empty(self):
        # FND-025: another plugin's copy (any version) wrote the entry; a truthy non-dict must not break readers.
        sp = mesh.Mesh("spooler", "Spooler", "1")
        sp.join()
        reg = sys.modules[mesh.REGISTRY]
        reg.entries = {**reg.entries, "spooler": {**reg.entries["spooler"], "caps": ["x"], "page": "tab",
                                                  "wizard": 1, "printers": {"a": 1}}}
        peer = self.u1.peer("spooler")
        self.assertEqual((peer.caps, peer.page, peer.wizard, peer.printers), ({}, {}, {}, []))
        self.assertIsNone(peer.cap("spool_source"))
        self.assertEqual(peer.cap_state("spool_source"), "update")
        row = self.u1.companions(["spooler"])[0]
        self.assertEqual((row["open"], row["wizard_done"]), ("tab", False))


class MailboxTest(unittest.TestCase):
    def setUp(self):
        fresh_registry(self)
        self.spooler = mesh.Mesh("spooler", "Spooler", "1")
        self.u1 = mesh.Mesh("u1control", "U1 Control", "1")
        self.spooler.join()

    def test_requests_reach_the_owner_on_its_own_thread(self):
        self.assertTrue(self.u1.send("spooler", "open_window"))
        self.assertTrue(self.u1.send("spooler", "refresh", {"reason": "x" * 500, "n": 2, "on": True, "none": None}))
        got = self.spooler.drain_inbox()
        self.assertEqual([(m["from"], m["action"]) for m in got], [("u1control", "open_window"), ("u1control", "refresh")])
        self.assertEqual(len(got[1]["args"]["reason"]), mesh.ARG_TEXT_MAX)
        self.assertEqual(self.spooler.drain_inbox(), [])

    def test_only_known_actions_and_small_plain_args(self):
        for action in ("write", "run", "", None):
            with self.assertRaises(ValueError):
                self.u1.send("spooler", action)
        for args in ({"path": "/x"}, {"file_name": "x"}, {"token": "t"}, {"password": "p"}, {"config": 1},
                     {"api_key": "k"}, {"Bad": 1}, {1: 1}):
            with self.assertRaises(ValueError):
                self.u1.send("spooler", "refresh", args)
        for args in ({"cb": print}, {"rows": [1]}, {"n": float("inf")}):
            with self.assertRaises(TypeError):
                self.u1.send("spooler", "refresh", args)
        self.assertFalse(self.u1.send("kobracontrol", "open_window"))   # not loaded: nothing queued

    def test_an_unloaded_instance_leaves_its_replacements_requests(self):
        old = self.spooler
        old.leave()
        new = mesh.Mesh("spooler", "Spooler", "1")
        new.join()
        self.u1.send("spooler", "open_window")
        self.assertEqual(old.drain_inbox(), [])   # a late beat of the unloaded one
        self.assertEqual([m["action"] for m in new.drain_inbox()], ["open_window"])

    def test_the_inbox_is_bounded_and_goes_with_its_owner(self):
        for i in range(mesh.INBOX_MAX + 10):
            self.u1.send("spooler", "refresh", {"n": i})
        got = self.spooler.drain_inbox()
        self.assertEqual((len(got), got[0]["args"]["n"]), (mesh.INBOX_MAX, 10))
        self.u1.send("spooler", "wizard")
        self.spooler.leave()
        self.assertNotIn("spooler", sys.modules[mesh.REGISTRY].inbox)

    def test_beat_touches_syncs_and_hands_requests_to_the_owner(self):
        handled, logs = [], []
        root = tempdir(self)
        sp = mesh.Mesh("spooler", "Spooler", "1", root=root, log=logs.append)
        sp.join()
        sp.ready()
        self.u1.send("spooler", "wizard")
        sp.beat(handled.append, lambda: {"provides": {"stock": 1}})
        self.assertEqual([m["action"] for m in handled], ["wizard"])
        self.assertTrue(os.path.exists(os.path.join(root, "spooler", "presence.json")))

        def boom(request):
            raise RuntimeError("plugin bug")
        self.u1.send("spooler", "refresh")
        sp.beat(boom)
        self.assertIn("plugin bug", logs[0])

    def test_a_failing_request_does_not_drop_the_others_drained_with_it(self):
        # FND-005: drained requests are out of the registry; one raising handler must not lose the rest.
        handled, logs = [], []
        sp = mesh.Mesh("spooler", "Spooler", "1", log=logs.append)
        sp.join()
        self.u1.send("spooler", "refresh", {"n": 1})
        self.u1.send("spooler", "refresh", {"n": 2})

        def handle(request):
            if request["args"]["n"] == 1:
                raise RuntimeError("plugin bug")
            handled.append(request["args"]["n"])
        sp.beat(handle)
        self.assertEqual(handled, [2])
        self.assertIn("plugin bug", logs[0])

    def test_start_runs_the_beat_and_leave_stops_it(self):
        handled = []
        thread = self.spooler.start(handled.append, every=0.01)
        self.u1.send("spooler", "open_window")
        deadline = time.monotonic() + 5
        while not handled and time.monotonic() < deadline:
            time.sleep(0.01)
        self.assertEqual(handled[0]["action"], "open_window")
        self.spooler.leave()
        thread.join(5)
        self.assertFalse(thread.is_alive())

    def test_a_restart_while_the_old_beat_is_busy_keeps_one_beat(self):
        """leave() then join()+start() while the old beat is inside handle(): the old beat ends, the new one runs."""
        inside, release, handled = threading.Event(), threading.Event(), []

        def handle(request):
            handled.append(request["action"])
            if len(handled) == 1:
                inside.set()
                release.wait(5)
        old = self.spooler.start(handle, every=0.01)
        self.u1.send("spooler", "open_window")
        self.assertTrue(inside.wait(5))
        self.spooler.leave()
        self.spooler.join()
        new = self.spooler.start(handle, every=0.01)
        self.addCleanup(self.spooler.leave)
        release.set()
        old.join(5)
        self.assertFalse(old.is_alive())
        self.assertTrue(new.is_alive())
        self.u1.send("spooler", "refresh")
        deadline = time.monotonic() + 5
        while len(handled) < 2 and time.monotonic() < deadline:
            time.sleep(0.01)
        self.assertEqual(handled, ["open_window", "refresh"])


class LegacyTest(unittest.TestCase):
    def setUp(self):
        fresh_registry(self)
        self.root = tempdir(self)
        self.clock = Clock()
        self.a = mesh.Mesh("u1control", "U1 Control", "0.32.0", root=self.root, clock=self.clock, pid_of_process=101)
        self.b = mesh.Mesh("u1control", "U1 Control", "0.32.0", root=self.root, clock=self.clock, pid_of_process=202)
        self.path = os.path.join(self.root, "u1control", "presence.json")

    def read(self):
        with open(self.path, encoding="utf-8") as f:
            return json.load(f)

    def test_reload_while_waiting_for_file(self):
        self.b.process = self.a.process
        self.a.ready()
        self.a.join()
        self.assertTrue(self.a.sync_legacy())
        waiting = threading.Event()
        lock = mesh._file_lock

        def delayed(*args):
            waiting.set()
            return lock(*args)

        results = []
        with lock(self.path, 2), mock.patch.object(mesh, "_file_lock", delayed):
            thread = threading.Thread(target=lambda: results.append(self.a.sync_legacy()))
            thread.start()
            self.assertTrue(waiting.wait(2))
            self.b.ready()
            self.b.join()
        thread.join(5)
        self.assertEqual(results, [False])
        self.assertTrue(self.b.sync_legacy())
        self.assertFalse(self.a.sync_legacy())
        self.assertEqual(self.read()["session"], self.b.session)
        self.b.leave()
        self.assertFalse(self.a.sync_legacy())
        self.a.leave()
        self.assertEqual(self.read()["state"], "stopped")

    def test_legacy_restart_cannot_replace_registered_session(self):
        self.b.process = self.a.process
        for writer in (self.a, self.b):
            writer.ready()
            writer.join()
            self.assertTrue(writer.sync_legacy())
        self.a.leave()
        self.a.start(every=3600)
        self.addCleanup(self.a.leave)
        legacy = mesh.Mesh(self.a.id, "U1", "1", self.root, pid_of_process=self.a.process)
        legacy.ready()
        self.assertFalse(self.a.sync_legacy())
        self.assertFalse(legacy.sync_legacy())
        self.assertEqual(self.read()["session"], self.b.session)
        self.b.leave()
        self.assertFalse(self.a.sync_legacy())
        self.assertTrue(legacy.sync_legacy())

    def test_write_timeout_reaches_beat(self):
        logs = []
        self.a.log = logs.append
        self.a.ready()
        with mock.patch.object(mesh, "_write_json", side_effect=TimeoutError("disk")):
            with self.assertRaisesRegex(TimeoutError, "disk"):
                self.a.sync_legacy()
            self.a.beat(legacy=dict)
        self.assertEqual(logs, ["mesh: legacy presence failed (TimeoutError('disk'))"])

    def test_legacy_failure_does_not_block_mailbox(self):
        self.a.ready()
        self.a.join()
        received, logs = [], []
        self.a.log = logs.append
        for error in (ValueError(), OSError()):
            self.b.send(self.a.id, "refresh")
            with mock.patch.object(mesh, "_write_json", side_effect=error):
                self.a.beat(received.append, mock.Mock(side_effect=error) if isinstance(error, ValueError) else dict)
            self.a.beat(received.append)
        self.assertEqual([m["action"] for m in received], ["refresh", "refresh"])
        self.assertEqual(len(logs), 2)
        with mock.patch.object(mesh, "_file_lock", side_effect=mesh._LockTimeout):
            self.assertFalse(self.a.sync_legacy())
        self.assertIn("lock timeout", logs[-1])
        self.a.leave()
        self.b.ready()
        self.assertTrue(self.b.sync_legacy())
        self.a.join()
        self.assertFalse(self.a.sync_legacy())
        self.assertIn("another process", logs[-1])

    def test_nothing_is_written_before_ready(self):
        self.assertFalse(self.a.sync_legacy({}))
        self.assertFalse(self.a.stop_legacy())
        self.assertFalse(os.path.exists(os.path.join(self.root, "u1control")))
        self.assertFalse(mesh.Mesh("u1control", "U1", "1").sync_legacy())   # no data folder: nothing to write

    def test_one_window_writes_the_legacy_presence(self):
        self.a.ready()
        self.b.ready()
        self.assertTrue(self.a.sync_legacy({"links": 5, "locations": [{"host": "192.0.2.10", "name": "U1"}]}))
        doc = self.read()
        self.assertEqual((doc["schema"], doc["version"], doc["plugin"], doc["pid"], doc["state"], doc["links"]),
                         (mesh.LEGACY_SCHEMA, 1, "u1control", 101, "active", 5))
        self.assertFalse(self.b.sync_legacy({}))       # the other window: the file is fresh and not its own
        self.clock.t += 5
        self.assertTrue(self.a.sync_legacy({}))        # the leader keeps writing
        self.assertFalse(self.b.stop_legacy())         # and only the leader marks it stopped
        self.assertTrue(self.a.stop_legacy())
        self.assertEqual(self.read()["state"], "stopped")
        self.assertTrue(self.b.sync_legacy({}))        # the follower takes over at its next beat
        self.assertEqual(self.read()["pid"], 202)
        self.clock.t += mesh.FRESH + 1                 # the leader is gone without a word (a crash)
        self.assertTrue(self.a.sync_legacy({}))
        self.assertEqual(self.read()["pid"], 101)

    def test_a_beat_racing_leave_does_not_mark_the_presence_active_again(self):
        """leave() while the beat thread is inside beat(): its sync_legacy runs after stop_legacy, and must not win."""
        self.a.ready()
        self.a.join()
        self.assertTrue(self.a.sync_legacy({}))
        self.a.leave()
        self.assertEqual(self.read()["state"], "stopped")
        self.assertFalse(self.a.sync_legacy({}))      # the late beat
        self.assertEqual(self.read()["state"], "stopped")
        self.a.join()                                  # joining again writes again
        self.assertTrue(self.a.sync_legacy({}))
        self.assertEqual(self.read()["state"], "active")
        self.a.leave()
        self.a.start(every=3600)                       # a plugin on the presence file alone starts again, no join
        self.addCleanup(self.a.leave)
        self.assertTrue(self.a.sync_legacy({}))

    def test_bad_files_and_a_future_time_are_taken_over(self):
        self.a.ready()
        os.makedirs(os.path.dirname(self.path))
        for content in ("not json", "[]", json.dumps({"pid": 202, "state": "active", "ts": "x"}),
                        json.dumps({"pid": 202, "state": "active", "ts": self.clock.t + 60})):
            with open(self.path, "w", encoding="utf-8") as f:
                f.write(content)
            self.assertTrue(self.a.sync_legacy({}), content)

    def test_fields_cannot_overwrite_the_envelope(self):
        self.a.ready()
        self.a.sync_legacy({"pid": 999, "plugin": "spooler", "state": "stopped", "extra": 1})
        doc = self.read()
        self.assertEqual((doc["pid"], doc["plugin"], doc["state"], doc["extra"]), (101, "u1control", "active", 1))
        with self.assertRaises(TypeError):
            self.a.sync_legacy({"f": print})

    def test_an_older_plugin_is_read_from_its_file(self):
        root = os.path.join(self.root, "spooler")
        os.makedirs(root)
        doc = {"schema": mesh.LEGACY_SCHEMA, "version": 1, "plugin": "spooler", "plugin_version": "0.39.0",
               "session": "s1", "pid": 101, "ts": self.clock.t, "state": "active", "provides": {"stock": 1}}
        cases = [({}, "running"), ({"pid": 7}, "other_process"), ({"state": "stopped"}, "stopped"),
                 ({"ts": self.clock.t - mesh.FRESH - 1}, "stale"), ({"ts": self.clock.t + 60}, "stale"),
                 ({"version": 2}, "incompatible"), ({"session": ""}, "incompatible"), ({"state": "x"}, "incompatible"),
                 ({"plugin": "other"}, "incompatible"), ({"ts": None}, "incompatible")]
        for change, state in cases:
            with open(os.path.join(root, "presence.json"), "w", encoding="utf-8") as f:
                json.dump({**doc, **change}, f)
            peer = self.a.peer("spooler")
            self.assertEqual((peer.state, peer.source), (state, "file"), change)
        self.assertEqual((peer.version, peer.session, peer.legacy["provides"]), ("0.39.0", "s1", {"stock": 1}))
        self.assertIsNone(self.a.peer("spooler", legacy=False))
        self.assertIsNone(self.a.peer("kobracontrol"))   # no file
        self.assertIsNone(self.a.peer("secrets"))        # never a path OrcaSlicer refuses

    def test_a_busy_lock_skips_the_beat(self):
        self.a.ready()
        with mock.patch.object(mesh, "LOCK_WAIT", 0.05):
            with mesh._file_lock(self.path, 1):
                held = subprocess.Popen([sys.executable, "-c", "import time; time.sleep(0)"])
                held.wait()
            # held here by this process: another handle on the same lock file waits, then gives up
            with mesh._file_lock(self.path, 1):
                b = mesh.Mesh("u1control", "U1", "1", root=self.root, pid_of_process=303)
                b.ready()
                with mock.patch.object(mesh, "_file_lock", side_effect=mesh._LockTimeout("busy")):
                    self.assertFalse(b.sync_legacy({}))
                    self.assertFalse(b.stop_legacy())

    def test_leave_logs_a_failed_stop(self):
        logs = []
        m = mesh.Mesh("u1control", "U1", "1", root=self.root, log=logs.append)
        m.join()
        with mock.patch.object(m, "stop_legacy", side_effect=OSError("read-only")):
            m.leave()
        self.assertIn("read-only", logs[0])


TWO_WINDOWS = """
import json, os, sys, time
sys.path.insert(0, sys.argv[1])
import mesh
root, out, seconds = sys.argv[2], sys.argv[3], float(sys.argv[4])
m = mesh.Mesh("u1control", "U1 Control", "1", root=root)
m.ready()
m.join()
end = time.time() + seconds
seen = []
while time.time() < end:
    m.sync_legacy({})
    peer = m.peer("u1control", legacy=False)
    try:
        with open(os.path.join(root, "u1control", "presence.json"), encoding="utf-8") as f:
            seen.append(json.load(f)["pid"])
    except (OSError, ValueError):
        pass
    time.sleep(0.02)
with open(out, "w") as f:
    json.dump({"pid": os.getpid(), "seen": seen, "self_running": peer.state}, f)
# Stay joined until the test has both answers: a window that leaves first hands the file to the other, and the
# other's last samples would see that hand-over (what happened when a loaded machine started them apart).
while not os.path.exists(out + ".release"):
    time.sleep(0.02)
m.leave()
"""


class TwoWindowsTest(unittest.TestCase):
    def test_two_processes_converge_on_one_writer(self):
        root = tempdir(self)
        outs = [os.path.join(root, "a.json"), os.path.join(root, "b.json")]
        procs = [subprocess.Popen([sys.executable, "-c", TWO_WINDOWS, PYTHON, root, out, "1.5"]) for out in outs]
        for out in outs:
            deadline = time.time() + 60
            while not os.path.exists(out) and time.time() < deadline:
                time.sleep(0.02)
        for out in outs:
            open(out + ".release", "w").close()
        for p in procs:
            self.assertEqual(p.wait(60), 0)
        results = []
        for out in outs:
            with open(out, encoding="utf-8") as f:
                results.append(json.load(f))
        # Each process sees itself in its own registry; the file settles on one pid and stays there.
        self.assertEqual([r["self_running"] for r in results], ["running", "running"])
        for r in results:
            tail = r["seen"][len(r["seen"]) // 3:]
            self.assertEqual(len(set(tail)), 1, "the presence file alternated: %r" % (sorted(set(tail)),))
        self.assertEqual(results[0]["seen"][-1], results[1]["seen"][-1])
        self.assertEqual([n for n in os.listdir(os.path.join(root, "u1control")) if n.endswith(".tmp")], [])


class CompanionsTest(unittest.TestCase):
    def setUp(self):
        fresh_registry(self)
        self.root = tempdir(self)
        self.clock = Clock()
        self.u1 = mesh.Mesh("u1control", "U1 Control", "1", root=self.root, clock=self.clock)

    def test_installed_is_unknown(self):
        self.assertEqual(self.u1.installed(), {})
        self.assertEqual(self.u1.installed(force=True), {})

    def test_companion_rows(self):
        spooler = mesh.Mesh("spooler", "Spooler", "0.40.0", clock=self.clock)
        spooler.join(caps={"spool_source": {"v": 1}}, page={"kind": "tab", "window": True}, wizard={"done": True})
        rows = {r["id"]: r for r in self.u1.companions(needs={"spooler": {"spool_source": 1}})}
        self.assertEqual(list(rows), ["spooler", "kobracontrol"])   # the catalog's relevant list for U1 Control
        self.assertEqual((rows["spooler"]["state"], rows["spooler"]["open"], rows["spooler"]["version"],
                          rows["spooler"]["wizard_done"]), ("running", "window", "0.40.0", True))
        self.assertEqual((rows["kobracontrol"]["state"], rows["kobracontrol"]["open"]), ("absent", None))
        self.assertTrue(rows["kobracontrol"]["url"].startswith("https://cloud.orcaslicer.com/p/"))
        self.assertEqual(rows["kobracontrol"]["text"], "Kobra Control isn't running in this OrcaSlicer.")
        rows = {r["id"]: r for r in self.u1.companions(["spooler", "organizer"], needs={"spooler": {"slot_links": 1}})}
        self.assertEqual((rows["spooler"]["state"], rows["organizer"]["state"]), ("update", "absent"))
        spooler.update(caps={"slot_links": {"v": 2}}, page={"kind": "tab", "url": "http://127.0.0.1:7125/"})
        row = self.u1.companions(["spooler"], needs={"spooler": {"slot_links": 1}})[0]
        self.assertEqual(row["state"], "newer")
        row = self.u1.companions(["spooler"])[0]
        self.assertEqual((row["open"], row["page_url"]), ("url", "http://127.0.0.1:7125/"))
        spooler.update(page={"kind": "tab"})
        self.assertEqual(self.u1.companions(["spooler"])[0]["open"], "tab")
        self.clock.t += mesh.STALE + 1
        self.assertEqual(self.u1.companions(["spooler"])[0]["open"], None)   # not answering: nothing to open
        self.assertEqual(mesh.Mesh("organizer", "Organizer", "1").companions(), [])
        self.assertEqual(self.u1.companions(["unknown_plugin"])[0]["name"], "unknown_plugin")

    def test_an_older_companion_from_its_file(self):
        folder = os.path.join(self.root, "spooler")
        os.makedirs(folder)
        doc = {"schema": mesh.LEGACY_SCHEMA, "version": 1, "plugin": "spooler", "plugin_version": "0.39.0",
               "session": "s", "pid": os.getpid(), "ts": self.clock.t, "state": "active"}
        with open(os.path.join(folder, "presence.json"), "w", encoding="utf-8") as f:
            json.dump(doc, f)
        self.assertEqual(self.u1.companions(["spooler"])[0]["state"], "running")
        self.assertEqual(self.u1.companions(["spooler"], needs={"spooler": {"spool_source": 1}})[0]["state"], "update")
        with open(os.path.join(folder, "presence.json"), "w", encoding="utf-8") as f:
            json.dump({**doc, "state": "stopped"}, f)
        self.assertEqual(self.u1.companions(["spooler"])[0]["state"], "absent")


class HelpersTest(unittest.TestCase):
    def test_data_root(self):
        root = tempdir(self)
        os.makedirs(os.path.join(root, "system"))
        storage = os.path.join(root, "orca_plugins", "plugin_data", "abc")
        self.assertEqual(mesh.data_root(storage), root)
        self.assertEqual(mesh.data_root(""), "")
        self.assertEqual(mesh.data_root(None), "")

    def test_checkout_beside_unrelated_system_folder(self):
        root = tempdir(self)
        os.makedirs(os.path.join(root, "system"))
        checkout = os.path.join(root, "orca_plugins", "source")
        os.makedirs(os.path.join(checkout, ".git"))
        self.assertEqual(mesh.data_root(os.path.join(checkout, "python", "mesh.py")), "")

    def test_plain_data_limits(self):
        nested = []
        for _ in range(40):
            nested = [nested]
        with self.assertRaises(ValueError):
            mesh.plain(nested)
        self.assertEqual(mesh.plain((1, "a", None, True, 2.5)), [1, "a", None, True, 2.5])

    def test_data_root_outside_orca(self):
        root = tempdir(self)
        self.assertEqual(mesh.data_root(os.path.join(root, "dev-install")), "")

    def test_data_root_real_install_layouts_and_a_checkout_without_system(self):
        """A real OrcaSlicer data folder always holds system/ (made at startup before plugins load): every install
        layout resolves to it as before. The same layout without system/ is a source checkout folder named
        orca_plugins and resolves to nothing."""
        root = tempdir(self)
        plugins = os.path.join(root, "orca_plugins")
        paths = [os.path.join(plugins, "plugin_data", "spooler"),
                 os.path.join(plugins, "plugin_data", "_subscribed", "user-1", "1111"),
                 os.path.join(plugins, "spooler"),
                 os.path.join(plugins, "_subscribed", "user-1", "1111", "__whl_extracted__", "spooler")]
        for path in paths:
            self.assertEqual(mesh.data_root(path), "", path)
        os.makedirs(os.path.join(root, "system"))
        for path in paths:
            self.assertEqual(mesh.data_root(path), root, path)

    def test_a_beat_without_a_handler_drops_requests(self):
        fresh_registry(self)
        sp = mesh.Mesh("spooler", "Spooler", "1")
        sp.join()
        mesh.Mesh("u1control", "U1", "1").send("spooler", "refresh")
        sp.beat()
        self.assertEqual(sp.drain_inbox(), [])

    def test_windows_lock_without_fcntl(self):
        calls = []

        class Msvcrt:
            LK_NBLCK, LK_UNLCK = 2, 0
            busy = 1

            def locking(self, fd, mode, size):
                calls.append(mode)
                if mode == self.LK_NBLCK and self.busy:
                    self.busy -= 1
                    raise OSError("locked")
        root = tempdir(self)
        with mock.patch.object(mesh, "fcntl", None), mock.patch.object(mesh, "msvcrt", Msvcrt(), create=True):
            with mesh._file_lock(os.path.join(root, "x.json"), 1):
                pass
        self.assertEqual(calls, [2, 2, 0])

    def test_write_failure_leaves_no_temporary_file(self):
        root = tempdir(self)
        path = os.path.join(root, "p", "presence.json")
        with mock.patch.object(mesh.os, "replace", side_effect=OSError("disk full")):
            with self.assertRaises(OSError):
                mesh._write_json(path, {})
            with mock.patch.object(mesh.os, "remove", side_effect=OSError("busy")):
                with self.assertRaises(OSError):
                    mesh._write_json(path, {})
        self.assertFalse(os.path.exists(path))

    def test_lock_timeout_against_another_process(self):
        root = tempdir(self)
        path = os.path.join(root, "presence.json")
        ready = os.path.join(root, "ready")
        holder = subprocess.Popen([sys.executable, "-c", textwrap.dedent("""
            import sys, time
            sys.path.insert(0, sys.argv[1])
            import mesh
            with mesh._file_lock(sys.argv[2], 5):
                open(sys.argv[3], "w").close()
                time.sleep(1.0)
            """), PYTHON, path, ready])
        self.addCleanup(holder.wait, 30)
        deadline = time.monotonic() + 20
        while not os.path.exists(ready):
            self.assertIsNone(holder.poll())
            self.assertLess(time.monotonic(), deadline)
            time.sleep(0.01)
        with self.assertRaises(TimeoutError):
            with mesh._file_lock(path, 0.1):
                pass


AUDIT = """
import json, os, sys
sys.path.insert(0, sys.argv[1])
root = sys.argv[2]
events = []
def hook(event, args):
    if event == "open":
        events.append([event, args[0] if isinstance(args[0], str) else type(args[0]).__name__, str(args[1]), args[2]])
    elif event in ("os.remove", "os.rename", "os.replace", "os.mkdir", "tempfile.mkstemp", "os.fdopen",
                   "subprocess.Popen", "socket.connect"):
        events.append([event, str(args[0]), "", 0])
import mesh
sys.addaudithook(hook)
m = mesh.Mesh("u1control", "U1 Control", "1", root=root)
m.join(caps={"slot_links": {"v": 1}})
m.peer("spooler"); m.companions(); m.sync_legacy({}); m.stop_legacy(); m.beat(None, lambda: {})
before = list(events)
m.ready()
m.sync_legacy({}); m.peer("spooler"); m.installed(force=True); m.leave()
print(json.dumps({"before": before, "after": events[len(before):]}))
"""


class AuditTest(unittest.TestCase):
    """OrcaSlicer's audit hook refuses writes before request_permissions and shows a targetless prompt for an open
    without a path. mesh.py does neither."""

    def test_no_write_before_ready_and_every_open_by_path(self):
        root = tempdir(self)
        os.makedirs(os.path.join(root, "system"))
        folder = os.path.join(root, "orca_plugins", "_subscribed", "u", "1")
        os.makedirs(folder)
        with open(os.path.join(folder, ".install_state.json"), "w") as f:
            json.dump({"plugin_name": "Spooler", "installed_version": "1", "enabled": True}, f)
        result = json.loads(run_child(AUDIT, root))

        def writes(events):
            return [e for e in events if e[0] != "open" or any(c in e[2] for c in "wa+x") or (e[3] or 0) & 0o3]
        self.assertEqual(writes(result["before"]), [])
        self.assertTrue(writes(result["after"]))   # after ready(): the presence file is written
        for event in result["before"] + result["after"]:
            self.assertNotIn(event[0], ("tempfile.mkstemp", "os.fdopen", "subprocess.Popen", "socket.connect"))
            if event[0] == "open":
                self.assertNotEqual(event[1], "int", "an open without a path: %r" % (event,))
                self.assertTrue(event[1].startswith(root), event)
                self.assertNotRegex(event[1][len(root):], r"(?i)conf|secret|cert")


DENIED = """
import json, os, sys
sys.path.insert(0, sys.argv[1])
root = sys.argv[2]
touched = []
def hook(event, args):
    # OrcaSlicer's audit hook refuses any plugin access to a file named .install_state.json (PluginAuditManager.cpp,
    # default_denied_filenames) and shows the user that it blocked the plugin.
    if event == "open" and isinstance(args[0], str) and os.path.basename(args[0]).startswith(".install_state.json"):
        touched.append(args[0])
        raise PermissionError("denied filename")
import mesh
sys.addaudithook(hook)
m = mesh.Mesh("u1control", "U1 Control", "1", root=root)
m.ready()
m.join()
rows = m.companions()
installed = m.installed(force=True)
print(json.dumps({"touched": touched, "rows": rows, "installed": installed}))
"""


class DeniedInstallStateTest(unittest.TestCase):
    """OrcaSlicer 2.5 denies plugins every .install_state.json: mesh never opens one, and an absent companion reads as
    not running here (with its listing), never as not installed."""

    def test_install_state_is_never_opened_and_absent_is_not_missing(self):
        root = tempdir(self)
        os.makedirs(os.path.join(root, "system"))
        for name, uuid in (("Spooler", "1111"), ("Kobra Control", "2222")):
            folder = os.path.join(root, "orca_plugins", "_subscribed", "user-1", uuid)
            os.makedirs(folder)
            with open(os.path.join(folder, ".install_state.json"), "w") as f:
                json.dump({"plugin_name": name, "installed_version": "1", "enabled": True}, f)
        result = json.loads(run_child(DENIED, root))
        self.assertEqual(result["touched"], [])
        self.assertEqual(result["installed"], {})
        self.assertEqual([(r["id"], r["state"]) for r in result["rows"]], [("spooler", "absent"), ("kobracontrol", "absent")])
        self.assertEqual(result["rows"][0]["text"], "Spooler isn't running in this OrcaSlicer.")
        self.assertTrue(result["rows"][0]["url"].startswith("https://cloud.orcaslicer.com/p/"))



class ConcurrentUpdateTest(unittest.TestCase):
    """Codex review 2026-12: update() merged against self._fields outside the registry lock, so two threads updating
    different fields (a printer worker's printers, the wizard's completion) could each publish a stale copy of the
    other's field."""

    def test_two_threads_updating_different_fields_keep_both(self):
        fresh_registry(self)
        m = mesh.Mesh("u1control", "U1 Control", "0.32.0", clock=Clock())
        m.join()
        gate, real = threading.Barrier(2), mesh.plain

        def slow_plain(value, depth=0):   # both merges in flight at once, unless the lock keeps them apart
            if depth == 0 and "caps" in value:
                try:
                    gate.wait(0.3)
                except threading.BrokenBarrierError:
                    pass
            return real(value, depth)
        with mock.patch.object(mesh, "plain", side_effect=slow_plain):
            threads = [threading.Thread(target=m.update, kwargs=kw) for kw in
                       ({"printers": [{"id": "a"}]}, {"wizard": {"done": True}})]
            for t in threads:
                t.start()
            for t in threads:
                t.join(5)
        entry = m.entry("u1control")
        self.assertEqual((entry["printers"], entry["wizard"]), ([{"id": "a"}], {"done": True}))


class ReplaceRetryTest(unittest.TestCase):
    """Review round 3: on Windows os.replace is refused while another window reads the file: retried, not lost."""

    def test_a_refused_replace_is_tried_again(self):
        d = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, d, True)
        path, real, calls = os.path.join(d, "m.json"), os.replace, []

        def flaky(src, dst):
            calls.append(dst)
            if len(calls) == 1:
                raise PermissionError(13, "in use")
            return real(src, dst)
        with mock.patch.object(mesh.os, "replace", flaky), mock.patch.object(mesh.os, "name", "nt"), mock.patch.object(mesh.time, "sleep"):
            mesh._write_json(path, {"a": 1})
        self.assertEqual(len(calls), 2)
        with open(path) as f:
            self.assertEqual(json.load(f), {"a": 1})


if __name__ == "__main__":
    unittest.main()
