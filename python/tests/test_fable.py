"""Regression tests for the 2026-12-13 review (FND-xxx; each failed before its fix)."""

import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import filmatch as fm  # noqa: E402
import projectsync  # noqa: E402


class GradedNylon(unittest.TestCase):
    """FND-001: a nylon grade is its nylon, never no family (an empty id turns into Generic PLA)."""

    CASES = {"PA6": "PA", "PA12": "PA", "PA612": "PA", "PA66": "PA", "PA11": "PA", "PA12-CF": "PA-CF",
             "PA6-CF": "PA-CF", "PA6-GF": "PA", "PAHT-CF": "PA-CF", "PAHT": "PA", "pa6 cf": "PA",
             "PPA6-CF": "PPA-CF", "PA-CF": "PA-CF", "PLA": "PLA", "PETG": "PETG"}

    def test_generic_family(self):
        for material, family in self.CASES.items():
            self.assertEqual(fm.generic_family(material), family, material)

    def test_generic_filament_id(self):
        for material, family in self.CASES.items():
            self.assertEqual(fm.generic_filament_id(material), fm.GENERIC_IDS[family], material)

    def test_projectsync_generic_preset(self):
        self.assertEqual(projectsync.generic_preset("PA6-CF"), "Generic PA-CF")
        self.assertEqual(projectsync.generic_preset("PA12", ["Generic PA @System"]), "Generic PA @System")

    def test_unknown_material_has_no_family(self):
        for material in ("PVB", "PPS-CF", "PEEK", ""):
            self.assertIsNone(fm.generic_family(material), material)
            self.assertEqual(fm.generic_filament_id(material), "", material)


if __name__ == "__main__":
    unittest.main()
