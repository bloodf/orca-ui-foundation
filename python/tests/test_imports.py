"""Every module imports at load, never inside a function. OrcaSlicer audits each file a plugin opens, and the
bytecode-cache write of a module first imported inside the plugin's scope (an import in a function body) reaches
that audit with no path, so the owner sees a permission prompt that can't name its target. Plugins vendor these
files and run the same check, so a function-level import here would fail every plugin's build after a bump."""

import ast
import glob
import os
import unittest

PYTHON = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def imports_in_functions(path):
    with open(path, encoding="utf-8") as f:
        tree = ast.parse(f.read())
    return ["%s: import in %s()" % (os.path.relpath(path, PYTHON), fn.name)
            for fn in ast.walk(tree) if isinstance(fn, (ast.FunctionDef, ast.AsyncFunctionDef, ast.Lambda))
            for node in ast.walk(fn) if isinstance(node, (ast.Import, ast.ImportFrom))]


class ImportsAtLoad(unittest.TestCase):
    def test_no_module_imports_inside_a_function(self):
        paths = sorted(p for p in glob.glob(os.path.join(PYTHON, "**", "*.py"), recursive=True)
                       if os.sep + "tests" + os.sep not in p)
        self.assertTrue(paths)
        self.assertEqual([f for p in paths for f in imports_in_functions(p)], [])


if __name__ == "__main__":
    unittest.main()
