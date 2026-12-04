"""Where DELTA_E_NEAR and DELTA_E_FAR (filmatch, CIEDE2000) come from: the CIEDE2000 value that accepts as many colour
pairs as an old cut-off did, over a fixed sample of nearby pairs (a random colour against itself moved by up to 80 per
channel, where those cut-offs decide). NEAR: the plugins' redmean cap of 120. FAR: Kobra Control's plain RGB distance
of 0.25 of black-white (on pairs moved by up to 160 per channel). Run: python3 python/calibrate_colour.py [redmean values]. Standard library only."""

import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import filmatch as fm  # noqa: E402

REDMEAN_CAP = 120.0
RGB_MAX = (3 * 255 ** 2) ** 0.5   # plain RGB distance of black and white


def redmean(a, b):
    r1, g1, b1 = (int(a[i:i + 2], 16) for i in (1, 3, 5))
    r2, g2, b2 = (int(b[i:i + 2], 16) for i in (1, 3, 5))
    rm = (r1 + r2) / 2
    return ((2 + rm / 256) * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + (2 + (255 - rm) / 256) * (b1 - b2) ** 2) ** 0.5


def pairs(n=40000, seed=20261204, spread=80):
    """n pairs: a random colour and the same colour moved by up to `spread` per channel (80: where a redmean cap of 120
    decides; 160 for Kobra's wider plain RGB cut-off)."""
    rnd = random.Random(seed)
    out = []
    for _ in range(n):
        a = [rnd.randrange(256) for _ in range(3)]
        b = [min(255, max(0, c + rnd.randint(-spread, spread))) for c in a]
        out.append(("#%02X%02X%02X" % tuple(a), "#%02X%02X%02X" % tuple(b)))
    return out


def rgb(a, b):
    return sum((int(a[i:i + 2], 16) - int(b[i:i + 2], 16)) ** 2 for i in (1, 3, 5)) ** 0.5


def calibrate(sample=None, cap=REDMEAN_CAP, metric="redmean"):
    """(threshold, share accepted by metric < cap, agreement): the CIEDE2000 value with the same share accepted.
    metric: "redmean" (filmatch.colour_distance before 5.22) or "rgb" (plain RGB distance)."""
    sample = sample or pairs()
    rm = [(redmean if metric == "redmean" else rgb)(a, b) for a, b in sample]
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
    t, share, agree = calibrate(pairs(spread=160), 0.25 * RGB_MAX, "rgb")
    print("plain RGB 0.25 (Kobra COLOUR_FAR) -> CIEDE2000 %.1f  (accepts %.1f%%; agree on %.1f%%)" % (t, 100 * share, 100 * agree))
