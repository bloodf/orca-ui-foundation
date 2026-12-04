"""Where COLOUR_NEAR (filmatch, CIEDE2000) comes from: the CIEDE2000 value that accepts as many colour pairs as the
plugins' old redmean cap of 120 did, over a fixed sample of nearby pairs (a random colour against itself moved by up to
80 per channel, where that cap decides). Run: python3 python/calibrate_colour.py. Standard library only."""

import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import filmatch as fm  # noqa: E402

REDMEAN_CAP = 120.0


def redmean(a, b):
    r1, g1, b1 = (int(a[i:i + 2], 16) for i in (1, 3, 5))
    r2, g2, b2 = (int(b[i:i + 2], 16) for i in (1, 3, 5))
    rm = (r1 + r2) / 2
    return ((2 + rm / 256) * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + (2 + (255 - rm) / 256) * (b1 - b2) ** 2) ** 0.5


def pairs(n=40000, seed=20261204):
    """n pairs: a random colour and the same colour moved by up to 80 per channel (the range where a cap of 120 bites)."""
    rnd = random.Random(seed)
    out = []
    for _ in range(n):
        a = [rnd.randrange(256) for _ in range(3)]
        b = [min(255, max(0, c + rnd.randint(-80, 80))) for c in a]
        out.append(("#%02X%02X%02X" % tuple(a), "#%02X%02X%02X" % tuple(b)))
    return out


def calibrate(sample=None, cap=REDMEAN_CAP):
    """(threshold, share accepted by redmean < cap, agreement): the CIEDE2000 value with the same share accepted."""
    sample = sample or pairs()
    rm = [redmean(a, b) for a, b in sample]
    de = [fm.ciede2000(fm.to_lab(a), fm.to_lab(b)) for a, b in sample]
    share = sum(1 for x in rm if x < cap) / len(rm)
    threshold = sorted(de)[int(share * len(de))]
    agree = sum(1 for r, d in zip(rm, de) if (r < cap) == (d < threshold)) / len(rm)
    return threshold, share, agree


if __name__ == "__main__":
    caps = [float(x) for x in sys.argv[1:]] or [REDMEAN_CAP]
    sample = pairs()
    for cap in caps:
        t, share, agree = calibrate(sample, cap)
        print("redmean %g -> CIEDE2000 %.1f  (accepts %.1f%% of the sample; the two agree on %.1f%% of pairs)"
              % (cap, t, 100 * share, 100 * agree))
