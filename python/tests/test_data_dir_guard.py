"""A source checkout or worktree that sits in a folder named orca_plugins is not OrcaSlicer's data folder: the mesh
must not take the checkout root's parent for one and write <parent>/<plugin>/presence.json there."""

import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
PYTHON = os.environ.get("OUI_PYTHON") or os.path.dirname(HERE)
sys.path[:0] = [PYTHON, HERE]

import mesh  # noqa: E402
from test_mesh import fresh_registry  # noqa: E402

PLUGIN = "dataguard"   # not a real plugin id: a regression shows up as a new <parent>/dataguard folder


def checkout_parent():
    """The parent of the nearest orca_plugins folder above this checkout ("" when there is none, as on CI)."""
    cur = HERE
    while os.path.dirname(cur) != cur:
        if os.path.basename(cur) == "orca_plugins":
            return os.path.dirname(cur)
        cur = os.path.dirname(cur)
    return ""


def snapshot(parent):
    """The names in parent (non-recursive) and in <parent>/<plugin> (recursive). Names only: sibling repos and other
    tools change mtimes there at any time, while the regression is a new <parent>/<plugin> folder or file."""
    if not parent:
        return set()
    out = set(os.listdir(parent))
    for base, dirs, files in os.walk(os.path.join(parent, PLUGIN)):
        out.update(os.path.join(base, name) for name in dirs + files)
    return out


class DataDirGuardTest(unittest.TestCase):
    def test_this_checkout_is_not_a_data_dir(self):
        self.assertEqual(mesh.data_root(mesh.__file__), "")
        self.assertEqual(mesh.data_root(os.path.join(PYTHON, "plugin_data", PLUGIN)), "")

    def test_the_mesh_flow_writes_nothing_beside_the_checkout(self):
        fresh_registry(self)
        parent = checkout_parent()
        before = snapshot(parent)
        m = mesh.Mesh(PLUGIN, "Data guard", "1", root=mesh.data_root(os.path.join(PYTHON, "plugin_data", PLUGIN)))
        m.ready()
        m.join()
        self.assertFalse(m.sync_legacy({}))   # the presence write that used to land in <parent>/<plugin>/
        m.companions(["spooler"])
        m.leave()
        m.stop_legacy()
        self.assertEqual(snapshot(parent), before)


if __name__ == "__main__":
    unittest.main()
