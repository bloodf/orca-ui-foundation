"""Two OrcaSlicer windows are two processes: shared files written from both must not collide or lose updates."""

import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import unittest
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
PYTHON = os.path.dirname(HERE)
sys.path.insert(0, PYTHON)

import filmatch as fm  # noqa: E402

# Each child process gets the same thread id (as two OrcaSlicer processes can), then saves its own keys.
WRITER = """
import sys, types
sys.path.insert(0, sys.argv[1])
import filmatch
filmatch.threading = types.SimpleNamespace(get_ident=lambda: 1)   # filmatch's view only: Python's shutdown needs the real one
for i in range(int(sys.argv[4])):
    filmatch.remember(sys.argv[2], {"%s-%d" % (sys.argv[3], i): "Preset %d" % i}, now=1)
"""

HOLDER = """
import sys, time
sys.path.insert(0, sys.argv[1])
import filmatch
with filmatch._file_lock(sys.argv[2]):
    open(sys.argv[3], "w").close()
    time.sleep(float(sys.argv[4]))
"""


class ProcessTest(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.dir, True)

    def run_children(self, script, *argsets):
        children = [subprocess.Popen([sys.executable, "-c", script, PYTHON, *args], stderr=subprocess.DEVNULL)
                    for args in argsets]
        for child in children:
            self.addCleanup(child.kill)
        return [c.wait(60) for c in children]

    def test_two_processes_with_one_thread_id_keep_every_match(self):
        path = os.path.join(self.dir, "matches.json")
        codes = self.run_children(WRITER, (path, "a", "40"), (path, "b", "40"), (path, "c", "40"))
        self.assertEqual(codes, [0, 0, 0])
        entries = fm.load_matches(path)["entries"]
        self.assertEqual(len(entries), 120)
        self.assertEqual([n for n in os.listdir(self.dir) if n.endswith(".tmp")], [])

    def test_temporary_names_carry_the_process(self):
        with mock.patch.object(fm.threading, "get_ident", return_value=1), \
                mock.patch.object(fm.os, "replace", side_effect=OSError("stop")) as replace:
            with self.assertRaises(OSError):
                fm._write_bytes(os.path.join(self.dir, "x.json"), b"{}")
        self.assertIn(".%d." % os.getpid(), os.path.basename(replace.call_args[0][0]))

    def test_the_lock_waits_for_another_process_and_times_out(self):
        path = os.path.join(self.dir, "matches.json")
        ready = os.path.join(self.dir, "ready")
        holder = subprocess.Popen([sys.executable, "-c", HOLDER, PYTHON, path, ready, "0.6"], stderr=subprocess.DEVNULL)
        self.addCleanup(holder.wait, 30)
        self.addCleanup(holder.kill)
        deadline = time.monotonic() + 20
        while not os.path.exists(ready):
            self.assertIsNone(holder.poll(), "the holder ended before taking the lock")
            self.assertLess(time.monotonic(), deadline)
            time.sleep(0.01)
        with self.assertRaises(TimeoutError):
            with fm._file_lock(path, wait=0.1):
                pass
        started = time.monotonic()
        with fm._file_lock(path):
            waited = time.monotonic() - started
        self.assertGreater(waited, 0.2)
        self.assertEqual(sorted(os.listdir(self.dir)), [".matches.json.lock", "ready"])

    def test_an_index_fetched_by_another_window_is_not_fetched_again(self):
        with open(os.path.join(HERE, "fixtures", "ofd_index.json"), "rb") as f:
            body = f.read()
        calls = []

        def get(url, headers):
            calls.append(url)
            # Meanwhile another window fetched and saved the index.
            fm._write_bytes(os.path.join(self.dir, fm.OFD_INDEX), body)
            fm._write_bytes(os.path.join(self.dir, fm.OFD_META), json.dumps({"fetched": 1000}).encode())
            return 200, body, {}
        fm.ofd_index(self.dir, now=1000, get=get)
        self.assertEqual(len(calls), 1)
        stale_read = fm._ofd_read
        # This window read nothing before the lock; under the lock it reads the other window's fresh index.
        with mock.patch.object(fm, "_ofd_read", side_effect=[([], {}), stale_read(self.dir), stale_read(self.dir)]):
            result = fm.ofd_index(self.dir, now=1001, get=get)
        self.assertEqual((len(calls), result["error"]), (1, ""))
        self.assertTrue(result["profiles"])


class WindowsLockTest(unittest.TestCase):
    def test_msvcrt_locking_is_used_without_fcntl(self):
        calls = []

        class Msvcrt:
            LK_NBLCK, LK_UNLCK = 2, 0
            busy = 2

            def locking(self, fd, mode, size):
                calls.append((mode, size))
                if mode == self.LK_NBLCK and self.busy:
                    self.busy -= 1
                    raise OSError("locked")
        d = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, d, True)
        with mock.patch.object(fm, "fcntl", None), mock.patch.object(fm, "msvcrt", Msvcrt(), create=True):
            with fm._file_lock(os.path.join(d, "m.json")):
                pass
        self.assertEqual(calls, [(2, 1), (2, 1), (2, 1), (0, 1)])


class InstallBundleTest(unittest.TestCase):
    def test_a_refused_install_does_not_roll_back_another_windows_preset(self):
        import threading
        root = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, root, True)
        preset = os.path.join(root, "user", "123", "_local", "b", "filament", "A (OFD).json")
        a_reloading, results = threading.Event(), {}

        def refused(bundle):   # window A: OrcaSlicer takes a while, then refuses the bundle
            a_reloading.set()
            time.sleep(0.4)
            raise ValueError("refused")

        def window_a():
            try:
                fm.install_bundle(root, ["123"], "b", "B", "1", {"A (OFD).json": {"name": "from A"}}, refused)
            except ValueError as e:
                results["a"] = str(e)

        a = threading.Thread(target=window_a)
        a.start()
        self.assertTrue(a_reloading.wait(10))
        results["b"] = fm.install_bundle(root, ["123"], "b", "B", "1", {"A (OFD).json": {"name": "from B"}}, lambda b: None)
        a.join(10)
        self.assertEqual(results, {"a": "refused", "b": "123"})
        with open(preset, encoding="utf-8") as f:
            self.assertEqual(json.load(f), {"name": "from B"})   # B's install, done after A's rollback, stays
        # The lock lives outside the bundle folder and outside _local: OrcaSlicer reads neither file as part of it.
        self.assertEqual(sorted(os.listdir(os.path.join(root, "user", "123"))), [".b.install.lock", "_local"])
        self.assertEqual(sorted(os.listdir(os.path.join(root, "user", "123", "_local"))), ["b"])
        self.assertEqual(sorted(os.listdir(os.path.join(root, "user", "123", "_local", "b"))), ["bundle_metadata.json", "filament"])


if __name__ == "__main__":
    unittest.main()
