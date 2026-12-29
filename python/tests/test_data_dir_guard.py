"""A source checkout or worktree that sits in a folder named orca_plugins is not OrcaSlicer's data folder: the mesh
must not take the checkout root's parent for one and write <parent>/<plugin>/presence.json there."""

import os
import sys
import tempfile
import unittest
from pathlib import Path

HERE = os.path.dirname(os.path.abspath(__file__))
PYTHON = os.environ.get("OUI_PYTHON") or os.path.dirname(HERE)
sys.path[:0] = [PYTHON, HERE]

import mesh  # noqa: E402
from test_mesh import fresh_registry  # noqa: E402

PLUGIN = "dataguard"   # not a real plugin id: a regression shows up as a new <parent>/dataguard folder


class DataDirGuardTest(unittest.TestCase):
    def test_checkout_is_not_a_data_dir(self):
        fresh_registry(self)
        with tempfile.TemporaryDirectory() as folder:
            parent = Path(folder).resolve()
            (parent / "system").mkdir()
            for sub in ("repo", "group/repo"):
                repo = parent / "orca_plugins" / sub
                repo.mkdir(parents=True)
                module = repo / "python" / "mesh.py"
                self.assertEqual(mesh.data_root(module), str(parent))
                marker = repo / ".git"
                for directory in (False, True):
                    with self.subTest(sub=sub, directory=directory):
                        if directory:
                            marker.mkdir()
                        else:
                            marker.touch()
                        self.assertEqual(mesh.data_root(module), "")
                        root = mesh.data_root(repo / "plugin_data" / PLUGIN)
                        self.assertEqual(root, "")
                        m = mesh.Mesh(PLUGIN, "Data guard", "1", root=root)
                        m.ready()
                        m.join()
                        self.assertFalse(m.sync_legacy({}))
                        m.companions(["spooler"])
                        m.leave()
                        m.stop_legacy()
                        self.assertFalse((parent / PLUGIN).exists())
                        if not directory:
                            marker.unlink()


if __name__ == "__main__":
    unittest.main()
