"""CIEDE2000 colour difference (filmatch.delta_e, 5.22.0): the reference pairs of Sharma, Wu and Dalal,
"The CIEDE2000 Color-Difference Formula: Implementation Notes, Supplementary Test Data, and Mathematical Observations"
(Color Research & Application 30(1), 2005), and the sRGB to CIELAB step."""

import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
# OUI_PYTHON: run against another copy of filmatch (python/slim, see test_slim.py).
if os.environ.get("OUI_PYTHON"):
    sys.path.insert(0, os.environ["OUI_PYTHON"])

import filmatch as fm  # noqa: E402

# L1, a1, b1, L2, a2, b2, ΔE00 (Sharma et al. 2005, table 1)
SHARMA = [
    (50.0000, 2.6772, -79.7751, 50.0000, 0.0000, -82.7485, 2.0425),
    (50.0000, 3.1571, -77.2803, 50.0000, 0.0000, -82.7485, 2.8615),
    (50.0000, 2.8361, -74.0200, 50.0000, 0.0000, -82.7485, 3.4412),
    (50.0000, -1.3802, -84.2814, 50.0000, 0.0000, -82.7485, 1.0000),
    (50.0000, -1.1848, -84.8006, 50.0000, 0.0000, -82.7485, 1.0000),
    (50.0000, -0.9009, -85.5211, 50.0000, 0.0000, -82.7485, 1.0000),
    (50.0000, 0.0000, 0.0000, 50.0000, -1.0000, 2.0000, 2.3669),
    (50.0000, -1.0000, 2.0000, 50.0000, 0.0000, 0.0000, 2.3669),
    (50.0000, 2.4900, -0.0010, 50.0000, -2.4900, 0.0009, 7.1792),
    (50.0000, 2.4900, -0.0010, 50.0000, -2.4900, 0.0010, 7.1792),
    (50.0000, 2.4900, -0.0010, 50.0000, -2.4900, 0.0011, 7.2195),
    (50.0000, 2.4900, -0.0010, 50.0000, -2.4900, 0.0012, 7.2195),
    (50.0000, -0.0010, 2.4900, 50.0000, 0.0009, -2.4900, 4.8045),
    (50.0000, -0.0010, 2.4900, 50.0000, 0.0010, -2.4900, 4.8045),
    (50.0000, -0.0010, 2.4900, 50.0000, 0.0011, -2.4900, 4.7461),
    (50.0000, 2.5000, 0.0000, 50.0000, 0.0000, -2.5000, 4.3065),
    (50.0000, 2.5000, 0.0000, 73.0000, 25.0000, -18.0000, 27.1492),
    (50.0000, 2.5000, 0.0000, 61.0000, -5.0000, 29.0000, 22.8977),
    (50.0000, 2.5000, 0.0000, 56.0000, -27.0000, -3.0000, 31.9030),
    (50.0000, 2.5000, 0.0000, 58.0000, 24.0000, 15.0000, 19.4535),
    (50.0000, 2.5000, 0.0000, 50.0000, 3.1736, 0.5854, 1.0000),
    (50.0000, 2.5000, 0.0000, 50.0000, 3.2972, 0.0000, 1.0000),
    (50.0000, 2.5000, 0.0000, 50.0000, 1.8634, 0.5757, 1.0000),
    (50.0000, 2.5000, 0.0000, 50.0000, 3.2592, 0.3350, 1.0000),
    (60.2574, -34.0099, 36.2677, 60.4626, -34.1751, 39.4387, 1.2644),
    (63.0109, -31.0961, -5.8663, 62.8187, -29.7946, -4.0864, 1.2630),
    (61.2901, 3.7196, -5.3901, 61.4292, 2.2480, -4.9620, 1.8731),
    (35.0831, -44.1164, 3.7933, 35.0232, -40.0716, 1.5901, 1.8645),
    (22.7233, 20.0904, -46.6940, 23.0331, 14.9730, -42.5619, 2.0373),
    (36.4612, 47.8580, 18.3852, 36.2715, 50.5065, 21.2231, 1.4146),
    (90.8027, -2.0831, 1.4410, 91.1528, -1.6435, 0.0447, 1.4441),
    (90.9257, -0.5406, -0.9208, 88.6381, -0.8985, -0.7239, 1.5381),
    (6.7747, -0.2908, -2.4247, 5.8714, -0.0985, -2.2286, 0.6377),
    (2.0776, 0.0795, -1.1350, 0.9033, -0.0636, -0.5514, 0.9082),
]


class Ciede2000Test(unittest.TestCase):
    def test_sharma_reference_pairs(self):
        for row in SHARMA:
            self.assertAlmostEqual(fm.ciede2000(row[:3], row[3:6]), row[6], places=4, msg=row)
            self.assertAlmostEqual(fm.ciede2000(row[3:6], row[:3]), row[6], places=4, msg="symmetric %r" % (row,))

    def test_srgb_to_lab(self):
        for hex_, lab in (("#FFFFFF", (100.0, 0.0, 0.0)), ("#000000", (0.0, 0.0, 0.0)),
                          ("#FF0000", (53.2408, 80.0925, 67.2032)), ("#00FF00", (87.7347, -86.1827, 83.1793)),
                          ("#0000FF", (32.2970, 79.1875, -107.8602)), ("#808080", (53.5850, 0.0, 0.0))):
            for got, want in zip(fm.to_lab(hex_), lab):
                self.assertAlmostEqual(got, want, places=2, msg=hex_)
        self.assertIsNone(fm.to_lab("red"))

    def test_delta_e_and_unknown_is_far(self):
        self.assertEqual(fm.delta_e("#000000", "000000"), 0)
        self.assertEqual(fm.delta_e("#ABCDEF", "abcdefff"), 0)
        self.assertEqual(fm.delta_e(None, "#000000"), fm.DELTA_E_UNKNOWN)
        self.assertGreater(fm.DELTA_E_UNKNOWN, fm.delta_e("#000000", "#FFFFFF"))
        self.assertAlmostEqual(fm.delta_e("#000000", "#FFFFFF"), 100.0, places=3)
        self.assertLess(fm.delta_e("#FF0000", "#EE1111"), fm.delta_e("#FF0000", "#00FF00"))
        # Perceptual, where redmean is not: two dark blues that look alike are closer than two light greens that don't.
        self.assertLess(fm.delta_e("#000080", "#00008C"), fm.delta_e("#00FF00", "#33FF66"))

    def test_colour_distance_stays_redmean(self):
        """Plugins compare colour_distance with redmean thresholds (COLOUR_CAP 120) and pin its numbers in tests."""
        self.assertEqual(fm.colour_distance(None, "#000000"), 765.0)
        self.assertEqual(fm.COLOUR_UNKNOWN, 765.0)
        self.assertAlmostEqual(fm.colour_distance("#000000", "#FFFFFF"), 764.83, places=2)
        if fm.colour_distance.__doc__ is not None:   # the slim copy has no docstrings
            self.assertIn("eprecated", fm.colour_distance.__doc__)

    def test_thresholds_match_their_calibration(self):
        import calibrate_colour
        sample = calibrate_colour.pairs(4000)
        near, _, agree = calibrate_colour.calibrate(sample, 120, "redmean")
        self.assertAlmostEqual(near, fm.DELTA_E_NEAR, delta=1.0)
        self.assertGreater(agree, 0.7)
        far, _, agree = calibrate_colour.calibrate(calibrate_colour.pairs(4000, spread=160), 0.25 * calibrate_colour.RGB_MAX, "rgb")
        self.assertAlmostEqual(far, fm.DELTA_E_FAR, delta=1.0)
        self.assertGreater(agree, 0.7)

    def test_near_and_far(self):
        self.assertLess(fm.delta_e("#C12E1F", "#B8301F"), fm.DELTA_E_NEAR)    # one red, two batches
        self.assertGreater(fm.delta_e("#C12E1F", "#E07A10"), fm.DELTA_E_NEAR)  # red against orange
        self.assertLess(fm.DELTA_E_NEAR, fm.DELTA_E_FAR)


class PresetColourTieTest(unittest.TestCase):
    def test_equal_presets_go_to_the_nearer_colour_by_delta_e(self):
        """A pure red head, two equally scored presets far from red: redmean called black nearer (403 against 625),
        CIEDE2000 calls white nearer (50.4 against 45.8). The intended 5.22 change for U1 Control's 19 such picks."""
        names = ["Generic PLA Black @U1", "Generic PLA White @U1"]
        colours = {names[0]: "#000000", names[1]: "#FFFFFF"}
        self.assertEqual(fm.pick_filament_preset(names, {"type": "PLA", "colour": "#FF0000"}, colours=colours), names[1])
        self.assertEqual(fm.pick_filament_preset(names, {"type": "PLA", "colour": "#200000"}, colours=colours), names[0])


if __name__ == "__main__":
    unittest.main()
