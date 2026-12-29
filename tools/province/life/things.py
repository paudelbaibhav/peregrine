"""What stands along the streets of the Terai towns, each drawn from its real measures: e-rickshaw, motorbike, scooter, bicycle, push carts, stall, tractor and trolley, goods of the shops. Own shapes, no maker's name."""
import math, random
import numpy as np
from parts import *

def erick():      # the electric rickshaw: 2.75 long, 1.0 wide, 1.75 high; driver in front, two benches face to face behind
    m = Model('erick'); R = .235
    fx, rx_ = 1.05, -.92; m.wheel((fx, 0, R), R, .075, 'star', n=20, spokes=6)
    for y in (-.44, .44): m.wheel((rx_, y, R), R, .075, 'star', n=20, spokes=6)
    m.box((-.32, 0, .33), (2.02, .94, .05), BODY, .01); m.box((-.32, 0, .295), (2.0, .60, .04), DARK, .008); m.box((-.32, 0, .358), (1.98, .88, .008), P((.30, .31, .32), .55, .6), .002)      # floor
    m.box((rx_, 0, .235), (.07, .86, .07), DARK, .01)
    for y in (-.40, .40):      # the leaf springs
        for k in range(3): m.tube(curve([(-1.22 + .07 * k, y, .27 - .012 * k), (-.92, y, .215 - .013 * k), (-.62 - .07 * k, y, .27 - .012 * k)], 4), .010, STEEL, 4)
    # front: a curved shield with lamp and screen
    prof = [(1.10, .42), (1.13, .55), (1.11, .75), (1.03, .95), (.94, 1.08)]; m.sheet([[(x - .10 * (abs(y) / .36) ** 2.2, y, z) for y in np.linspace(-.36, .36, 11)] for x, z in prof], BODY, .012)
    m.sheet([[(x - .09 * (abs(y) / .40) ** 2.2, y, z) for y in np.linspace(-.40, .40, 9)] for x, z in [(.93, 1.09), (.84, 1.36), (.76, 1.60)]], GLASS, .006)
    for s in (-1, 1): m.tube([(.855, s * .40, 1.08), (.75, s * .42, 1.36), (.68, s * .43, 1.62)], .014, CHROME, 6)
    m.lathe((1.11, 0, .80), [(0, .055), (.05, .05), (.078, .025), (.085, -.02), (.06, -.06)], CHROME, 14, 'x'); m.lathe((1.112, 0, .80), [(0, .060), (.045, .056), (.070, .030)], LAMP, 14, 'x')
    for s in (-1, 1): m.box((1.045, s * .24, .77), (.05, .07, .045), AMBER, .012); m.box((1.0, s * .30, .60), (.012, .06, .16), CHROME, .004)
    g = [(fx + .30 * math.cos(a), z, .24 + .30 * math.sin(a)) for a in np.linspace(.2, 2.9, 9) for z in [0]]; m.sheet([[(x, y, z - .05 * (y / .07) ** 2) for y in (-.07, -.035, 0, .035, .07)] for x, _, z in g], BODY, .008)      # mudguard
    for s in (-1, 1): m.tube([(fx, s * .062, R), (fx - .03, s * .065, .55), (.98, s * .05, .85)], .016, CHROME, 7)
    m.tube([(.98, 0, .84), (.90, 0, 1.05)], .018, STEEL, 7); m.tube([(.78, -.30, 1.03), (.86, -.22, 1.06), (.90, 0, 1.05), (.86, .22, 1.06), (.78, .30, 1.03)], .012, DARK, 7, smooth=3)
    for s in (-1, 1): m.bar((.83, s * .25, 1.055), (.77, s * .31, 1.03), .018, RUBBER, 7); m.tube([(.86, s * .22, 1.06), (.86, s * .34, 1.16)], .005, DARK, 4); m.box((.86, s * .37, 1.19), (.02, .11, .07), DARK, .01)
    m.box((.93, 0, 1.02), (.05, .20, .10), DARK, .02)
    # bodywork behind: side panels, back, benches
    for s in (-1, 1):
        m.plate([(-1.33, .33), (-1.33, .92), (-1.02, .92), (-.92, .72), (-.70, .60), (-.60, .33)], s * .475, s * .455, BODY); m.plate([(-1.28, .74), (-1.28, .86), (-1.06, .86), (-.98, .74)], s * .479, s * .474, CHROME)
        m.plate([(.28, .33), (.28, .66), (.50, .66), (.62, .50), (.68, .33)], s * .475, s * .455, BODY); a = np.linspace(.25, 2.89, 8); m.sheet([[(rx_ + .29 * math.cos(t), s * w, .245 + .29 * math.sin(t)) for w in (.40, .455, .505)] for t in a], BODY, .01)
        for x, y in ((-1.28, .44), (-.38, .46), (.36, .46)): m.bar((x, s * y, .34), (x + (.03 if x > 0 else -.0), s * .455, 1.62), .014, CHROME, 7)
        m.bar((-1.28, s * .465, 1.02), (-.38, s * .465, 1.02), .011, CHROME, 6); m.bar((-1.28, s * .465, 1.16), (-.38, s * .465, 1.16), .009, CHROME, 6)
        m.box((-.10, s * .50, .30), (.55, .09, .02), P((.3, .31, .32), .5, .7), .005)
    m.box((-1.335, 0, .62), (.03, .94, .60), BODY, .01); m.box((-1.355, 0, .74), (.012, .70, .16), CHROME, .004); m.box((-1.36, 0, .50), (.012, .30, .10), WHITE, .003)
    for s in (-1, 1): m.box((-1.36, s * .38, .55), (.03, .09, .06), RED, .01); m.box((-1.36, s * .38, .62), (.03, .09, .04), AMBER, .01)
    m.bar((-1.40, -.42, .36), (-1.40, .42, .36), .022, CHROME, 8)
    for x, b in ((-1.06, -1.26), (.02, .22)): m.box((x, 0, .48), (.40, .86, .24), BODY, .01); m.box((x, 0, .635), (.42, .88, .09), SEAT, .03); m.box((b, 0, .90), (.08, .86, .40), SEAT, .03, ry(-.12 if b < 0 else .12))
    m.box((.46, 0, .62), (.26, .50, .08), SEAT, .03); m.box((.40, 0, .48), (.20, .44, .24), DARK, .01)
    # roof: a cloth hood with a frilled edge on hoops
    X = np.linspace(-1.42, .86, 15); Y = np.linspace(-.52, .52, 13); m.sheet([[(x, y, 1.70 - .10 * (abs(y) / .52) ** 3.2 - .055 * max(0, (abs(x + .28) - .8) / .36) ** 2) for y in Y] for x in X], CLOTH, .012)
    for s in (-1, 1): m.sheet([[(x, s * .525, z + .018 * math.sin(x * 34) * (z < 1.55)) for x in np.linspace(-1.42, .86, 45)] for z in ((1.61, 1.545, 1.49) if s > 0 else (1.49, 1.545, 1.61))], CLOTH, .005)
    for x in (-1.28, -.38, .36): m.tube([(x, -.46, 1.60), (x, -.30, 1.675), (x, .30, 1.675), (x, .46, 1.60)], .011, CHROME, 6, smooth=3)
    m.box((-.30, 0, 1.725), (1.0, .62, .03), DARK, .008)      # what lies on the roof
    return m

def motorbike():      # a 125 to 150 commuter: wheelbase 1.32, 1.08 high, leaning on its side stand
    m = Model('motorbike'); R = .305; f, r = (.68, 0, R), (-.64, 0, R); m.wheel(f, R, .085, 'star', DARK, 26, 5); m.wheel(r, R, .10, 'star', DARK, 26, 5)
    m.lathe((.68, .045, R), [(.055, -.003), (.125, -.003), (.125, .003), (.055, .003)], CHROME, 20, 'y', True); m.box((.60, .055, .40), (.05, .03, .09), DARK, .008)
    top = np.array([.40, 0, .93])
    for s in (-1, 1): m.tube([(f[0], s * .085, f[2]), (.60, s * .085, .52)], .026, DARK, 9); m.tube([(.60, s * .085, .52), (top[0] + .02, s * .085, top[2])], .017, CHROME, 9)
    m.box((.505, 0, .75), (.06, .22, .03), DARK, .008); m.box((.42, 0, .925), (.08, .21, .025), DARK, .008)
    a = np.linspace(.35, 2.6, 9); m.sheet([[(f[0] + (R + .035) * math.cos(t), y, R + (R + .035) * math.sin(t) - 3.2 * y * y) for y in (-.06, -.03, 0, .03, .06)] for t in a], BODY, .006)
    m.tube([(.30, -.36, 1.03), (.37, -.24, 1.05), (.41, -.07, .97), (.41, .07, .97), (.37, .24, 1.05), (.30, .36, 1.03)], .012, CHROME, 8, smooth=4)
    for s in (-1, 1):
        m.bar((.345, s * .27, 1.045), (.295, s * .37, 1.03), .018, RUBBER, 8); m.tube([(.40, s * .25, 1.045), (.40, s * .37, 1.02)], .005, STEEL, 4); m.tube([(.36, s * .24, 1.05), (.33, s * .30, 1.17), (.33, s * .33, 1.19)], .005, DARK, 5); m.ball((.325, s * .37, 1.20), .055, DARK, 10, (.35, 1.1, .75)); m.box((.305, s * .37, 1.20), (.006, .085, .055), CHROME, .01)
        m.tube([(.50, s * .10, .80), (.49, s * .19, .80)], .007, DARK, 5); m.ball((.49, s * .20, .80), .028, AMBER, 8, (1, .8, .8)); m.tube([(-.72, s * .06, .72), (-.74, s * .15, .72)], .007, DARK, 5); m.ball((-.74, s * .16, .72), .026, AMBER, 8, (1, .8, .8))
    m.loft([oval((x, 0, z), w, h, 12, 3) for x, z, w, h in ((.44, .87, .17, .16), (.51, .87, .20, .20), (.565, .86, .19, .19), (.585, .86, .165, .165))], BODY); m.lathe((.585, 0, .86), [(0, .014), (.05, .010), (.078, -.002)], LAMP, 14, 'x'); m.loft([oval((x, 0, z), w, h, 10) for x, z, w, h in ((.42, .98, .16, .03), (.47, 1.02, .15, .09), (.50, 1.04, .10, .06))], DARK)
    # frame, tank, seat, tail
    m.tube([(.36, 0, .88), (.20, 0, .78), (-.20, 0, .74), (-.62, 0, .78)], .022, DARK, 7, smooth=3); m.tube([(.36, 0, .84), (.27, 0, .55), (.20, 0, .33), (-.18, 0, .28), (-.22, 0, .60), (-.20, 0, .74)], .019, DARK, 7)
    T = [(.36, .885, .10, .08), (.32, .915, .20, .17), (.22, .935, .275, .22), (.08, .925, .275, .21), (-.03, .885, .21, .15), (-.09, .855, .14, .09)]; m.loft([oval((x, 0, z), w, h, 14, 2.6) for x, z, w, h in T], BODY); m.lathe((.17, 0, 1.035), [(0, .016), (.028, .014), (.032, 0)], CHROME, 12)
    for s in (-1, 1): m.plate([(.30, .80), (.27, .93), (.10, .94), (.02, .86), (.10, .80)], s * .142, s * .130, DARK)
    S = [(-.03, .855, .16, .06), (-.14, .852, .22, .075), (-.32, .865, .26, .085), (-.42, .895, .25, .085), (-.62, .915, .22, .08), (-.72, .92, .15, .05)]; m.loft([oval((x, 0, z), w, h, 12, 3.2) for x, z, w, h in S], SEAT)
    for s in (-1, 1): m.plate([(-.04, .82), (-.72, .885), (-.78, .85), (-.60, .74), (-.30, .66), (-.10, .70)], s * .115, s * .085, BODY); m.tube([(-.42, s * .13, .87), (-.60, s * .14, .945), (-.76, s * .10, .985), (-.80, s * .0, .985)], .011, CHROME, 7, smooth=3); m.bar((-.36, s * .125, .74), (r[0], s * .125, R), .013, CHROME, 7); m.tube(np.array([(-.40 - .012 * k - .002, s * .125 + .030 * math.cos(k * 1.05), .69 - .0165 * k) for k in range(19)]), .006, RED if s < 0 else RED, 4, fine=True)
    m.box((-.785, 0, .86), (.05, .13, .07), RED, .015); m.sheet([[(x, y, z) for y in (-.065, 0, .065)] for x, z in ((-.74, .80), (-.86, .66), (-.93, .50), (-.95, .40))], DARK, .006); m.box((-.915, 0, .60), (.008, .17, .10), RED, .002, ry(.30))
    # engine, pipe, chain, pegs
    m.box((.02, 0, .37), (.30, .20, .17), ALLOY, .03); m.lathe((-.02, .115, .37), [(0, .035), (.075, .03), (.09, .0)], ALLOY, 14, 'y'); m.lathe((-.04, -.115, .37), [(.09, 0), (.075, -.03), (0, -.035)], ALLOY, 14, 'y')
    for k in range(7): m.box((.105 + .010 * k, 0, .47 + .024 * k), (.155, .155, .010), ALLOY if k % 7 < 6 else DARK, .003, ry(.35), fine=k % 2 == 1)
    m.box((.10, 0, .54), (.10, .10, .17), DARK, .01, ry(.35)); m.box((.175, 0, .66), (.12, .13, .06), ALLOY, .015, ry(.35))
    m.tube([(.235, -.03, .60), (.33, -.05, .50), (.27, -.09, .30), (.05, -.12, .235), (-.20, -.14, .245), (-.34, -.15, .29)], .019, CHROME, 8, smooth=4); m.tube([(-.32, -.15, .285), (-.40, -.155, .31), (-.86, -.16, .415), (-.92, -.16, .428)], [.02, .045, .048, .036], P((.16, .16, .165), .4, .6), 10); m.box((-.60, -.205, .365), (.30, .008, .05), CHROME, .004, ry(.22))
    for s in (-1, 1): m.tube([(-.18, s * .08, .33), (r[0], s * .085, R)], .018, DARK, 7); m.bar((-.02, s * .08, .275), (-.02, s * .23, .275), .010, STEEL, 6); m.bar((-.02, s * .16, .275), (-.02, s * .25, .275), .016, RUBBER, 7); m.bar((-.36, s * .10, .37), (-.36, s * .22, .37), .013, RUBBER, 6)
    m.box((-.40, .10, .335), (.46, .02, .09), DARK, .01, ry(-.03)); m.box((-.12, -.01, .60), (.20, .20, .16), DARK, .03)
    m.tube([(-.10, .06, .26), (-.16, .22, .015)], .010, STEEL, 6); m.tube([(-.60, .06, .78), (-.70, .10, .80), (-.70, .10, .62), (-.45, .10, .50)], .008, CHROME, 5)      # side stand, and the bar for a sari
    m.lean = .17; return m

def scooter():
    m = Model('scooter'); R = .225; f, r = (.62, 0, R), (-.62, 0, R); m.wheel(f, R, .085, 'star', ALLOY, 22, 5); m.wheel(r, R, .095, 'star', ALLOY, 22, 5)
    a = np.linspace(.15, 2.9, 10); m.sheet([[(f[0] + (R + .045) * math.cos(t), y, R + .01 + (R + .045) * math.sin(t) - 5 * y * y) for y in (-.085, -.05, 0, .05, .085)] for t in a], BODY, .008)
    for s in (-1, 1): m.tube([(f[0], s * .06, R), (.56, s * .06, .50)], .017, DARK, 7)
    m.tube([(.565, 0, .45), (.42, 0, .92)], .028, DARK, 8)
    W = lambda z: .20 + .12 * math.sin(max(0, min(1, (z - .28) / .62)) * 3.0); m.sheet([[(x + .02 - .55 * (y * 1.0) ** 2, y * W(z) / .5, z) for y in np.linspace(-.5, .5, 11)] for x, z in ((.44, .28), (.49, .40), (.545, .55), (.53, .70), (.475, .84), (.43, .90))], BODY, .02)
    m.sheet([[(x, y, z) for y in np.linspace(.17, -.17, 5)] for x, z in ((.40, .30), (.44, .50), (.42, .72), (.385, .88))], DARK, .012); m.box((.575, 0, .66), (.02, .10, .12), DARK, .008)
    m.loft([oval((x, 0, z), w, h, 12, 2.6) for x, z, w, h in ((.31, .965, .16, .07), (.38, .975, .25, .13), (.45, .965, .27, .15), (.50, .955, .20, .12))], BODY); m.box((.505, 0, .955), (.03, .16, .085), LAMP, .02); m.box((.345, 0, 1.03), (.09, .15, .03), DARK, .01, ry(.4))
    for s in (-1, 1):
        m.tube([(.39, s * .10, .985), (.36, s * .24, 1.0), (.31, s * .33, .985)], .012, DARK, 7); m.bar((.345, s * .24, .995), (.305, s * .345, .98), .018, RUBBER, 8); m.tube([(.39, s * .24, 1.0), (.37, s * .34, .985)], .005, STEEL, 4); m.tube([(.37, s * .20, 1.0), (.36, s * .27, 1.15)], .005, DARK, 5); m.ball((.35, s * .31, 1.18), .055, BODY, 10, (.4, 1.1, .75)); m.box((.327, s * .31, 1.18), (.006, .085, .05), CHROME, .01); m.box((.55, s * .155, .80), (.03, .05, .05), AMBER, .012)
    m.box((.14, 0, .30), (.56, .30, .06), DARK, .02); m.box((.14, 0, .335), (.44, .26, .015), PLAST, .004)
    B = [(-.10, .42, .22, .28), (-.18, .50, .32, .42), (-.36, .55, .36, .40), (-.62, .62, .32, .30), (-.80, .69, .20, .18), (-.88, .72, .10, .09)]; m.loft([oval((x, 0, z), w, h, 16, 2.8) for x, z, w, h in B], BODY)
    S = [(-.06, .725, .17, .06), (-.16, .745, .25, .09), (-.40, .765, .29, .10), (-.62, .80, .26, .09), (-.76, .81, .18, .05)]; m.loft([oval((x, 0, z), w, h, 12, 3.2) for x, z, w, h in S], SEAT)
    m.tube([(-.60, .13, .78), (-.78, .12, .85), (-.88, 0, .87), (-.78, -.12, .85), (-.60, -.13, .78)], .013, DARK, 7, smooth=3); m.box((-.875, 0, .73), (.03, .16, .06), RED, .012); m.sheet([[(x, y, z) for y in (-.07, 0, .07)] for x, z in ((-.80, .62), (-.90, .48), (-.94, .34))], DARK, .008); m.box((-.925, 0, .46), (.008, .17, .10), RED, .002, ry(.25))
    m.box((-.40, .10, .24), (.52, .10, .13), ALLOY, .03); m.tube([(-.30, -.11, .21), (-.45, -.14, .23), (-.84, -.15, .31)], [.02, .05, .045], P((.15, .15, .155), .45, .6), 10)
    for s in (-1, 1): m.tube([(-.10, s * .10, .22), (-.17, s * .16, .01)], .011, STEEL, 6)
    m.lean = 0; return m

def bicycle():
    m = Model('bicycle'); R = .335; f, r = (.55, 0, R), (-.53, 0, R)
    for c in (f, r): m.wheel(c, R, .036, 'wire', CHROME, 26, 20, .02)
    F = P((.06, .07, .08), .35, .1, 1); bb, st, hd, hu = (-.10, 0, .29), (-.25, 0, .80), (.36, 0, .84), (.385, 0, .73)
    for a, b, q in ((st, hd, .014), (bb, hu, .0155), (bb, st, .0145), (hd, hu, .018)): m.bar(a, b, q, F, 8)
    for s in (-1, 1): m.bar((bb[0], s * .02, bb[2]), (r[0], s * .055, R), .009, F, 6); m.bar((st[0], s * .015, st[2] - .03), (r[0], s * .055, R), .008, F, 6); m.tube([(.40, s * .04, .68), (.47, s * .05, .50), (.55, s * .055, R)], .011, F, 7, smooth=3)
    m.bar(st, (-.275, 0, .90), .012, CHROME, 7); m.bar(hd, (.35, 0, .96), .012, CHROME, 7); m.loft([oval((x, 0, z), w, h, 10) for x, z, w, h in ((-.40, .93, .20, .05), (-.33, .93, .21, .06), (-.24, .925, .13, .05), (-.14, .92, .05, .03))], SEAT)
    m.tube([(.20, -.27, .95), (.30, -.26, .97), (.36, -.12, .98), (.35, 0, .96), (.36, .12, .98), (.30, .26, .97), (.20, .27, .95)], .011, CHROME, 7, smooth=3)
    for s in (-1, 1): m.bar((.27, s * .265, .963), (.18, s * .27, .945), .016, RUBBER, 7)
    m.lathe((bb[0], .045, bb[2]), [(.075, -.003), (.09, -.003), (.09, .003), (.075, .003)], CHROME, 18, 'y', True)
    for k in range(4): a = .7 + k * 1.571; m.bar((bb[0], .045, bb[2]), (bb[0] + .08 * math.cos(a), .045, bb[2] + .08 * math.sin(a)), .005, CHROME, 4, fine=True)
    for s in (-1, 1): a = .5 if s > 0 else .5 + math.pi; e = (bb[0] + .17 * math.cos(a), s * .075, bb[2] + .17 * math.sin(a)); m.bar((bb[0], s * .06, bb[2]), e, .008, CHROME, 6); m.box((e[0], s * .125, e[2]), (.07, .09, .022), RUBBER, .005)
    m.box((-.32, .055, .315), (.52, .012, .09), F, .004)      # chain case
    for c, a0, a1 in ((f, .5, 2.7), (r, .25, 2.9)): m.sheet([[(c[0] + (R + .02) * math.cos(t), y, R + (R + .02) * math.sin(t) - 8 * y * y) for y in (-.027, 0, .027)] for t in np.linspace(a0, a1, 10)], F, .004)
    for y in (-.07, -.025, .025, .07): m.bar((-.32, y, .74), (-.78, y, .74), .005, STEEL, 4)
    for x in (-.36, -.56, -.76): m.bar((x, -.075, .738), (x, .075, .738), .005, STEEL, 4)
    for s in (-1, 1): m.bar((-.74, s * .07, .735), (r[0], s * .06, R), .005, STEEL, 4); m.tube([(-.50, s * .07, .32), (-.62, s * .13, .01)], .007, STEEL, 5)
    m.lathe((.43, 0, .86), [(0, .03), (.035, .02), (.04, 0), (.02, -.04), (0, -.045)], CHROME, 10, 'x'); m.lean = 0; return m

def fruits(m, x0, x1, y0, y1, z, seed, kinds):      # heaps of fruit, each a small ball
    q = random.Random(seed); n = len(kinds); w = (x1 - x0) / n
    for k, (rgb, r) in enumerate(kinds):
        cx, W, D = x0 + (k + .5) * w, w * .46, (y1 - y0) / 2; cy = (y0 + y1) / 2; m.ball((cx, cy, z), 1, P(tuple(c * .55 for c in rgb), .7), 8, (W * .92, D * .9, .15))
        for i in range(44):
            a, t = q.random() * 6.283, math.sqrt(q.random()); u, v = t * math.cos(a), t * math.sin(a); h = .15 * math.sqrt(max(0, 1 - t * t)); s = q.uniform(.8, 1.12); m.ball((cx + u * W * .92, cy + v * D * .9, z + h + r * .25), r * s, P(tuple(min(1, c * s) for c in rgb), .42), 6, fine=i % 3 > 0)

def cart(load='fruit'):      # the thela: a wooden deck on four bicycle wheels
    m = Model('cart_' + load); R = .30
    for x in (-.55, .55):
        for y in (-.42, .42): m.wheel((x, y, R), R, .036, 'wire', CHROME, 22, 14, .02)
        m.bar((x, -.46, R), (x, .46, R), .013, STEEL, 6); 
        for y in (-.34, .34): m.box((x, y, .48), (.05, .04, .36), RUST, .006)
    for y in (-.36, .36): m.box((0, y, .66), (1.75, .05, .07), WOOD, .008)
    q = random.Random(4)
    for k in range(9): s = q.uniform(.85, 1.1); m.box((-.84 + .21 * k, 0, .715), (.20, 1.0, .028), P(tuple(c * s for c in WOOD2.rgb), .88), .005)
    for y in (-.5, .5): m.box((0, y, .765), (1.90, .03, .09), WOOD, .006)
    m.box((-.94, 0, .765), (.03, 1.0, .09), WOOD, .006); m.box((.94, 0, .765), (.03, 1.0, .09), WOOD, .006); 
    for y in (-.38, .38): m.bar((.92, y, .72), (1.25, y, .86), .018, RUST, 6)
    m.bar((1.25, -.42, .86), (1.25, .42, .86), .018, RUST, 7)
    if load == 'fruit':
        fruits(m, -.90, .88, -.47, .02, .74, 1, [((.92, .45, .05), .040), ((.72, .07, .05), .040), ((.80, .70, .10), .046), ((.45, .60, .15), .044)]); fruits(m, -.90, .88, .02, .47, .74, 2, [((.88, .72, .10), .036), ((.90, .50, .08), .040), ((.30, .10, .24), .030), ((.75, .12, .08), .040)])
        for x in (-.8, .8):
            for y in (-.45, .45): m.bar((x, y, .74), (x, y, 2.02), .015, BAMBOO, 6)
        m.sheet([[(x, y, 2.10 - .12 * abs(y / .75) ** 1.5 + .025 * math.sin(3 * x + 4 * y)) for y in np.linspace(-.78, .78, 9)] for x in np.linspace(-1.12, 1.12, 11)], CLOTH, .008)
        m.box((.0, .30, 1.0), (.26, .20, .10), STEEL, .01); m.lathe((0, .30, 1.06), [(0, 0), (.11, .01), (.13, .03)], STEEL, 12)
    elif load == 'pani':      # snacks behind a glass case
        m.box((-.25, 0, .98), (1.1, .74, .46), P((.55, .62, .64), .08), .008); m.box((-.25, 0, 1.225), (1.16, .80, .03), BODY, .006); m.box((-.25, 0, .76), (1.16, .80, .04), BODY, .006)
        for x in (-.80, .30):
            for y in (-.37, .37): m.bar((x, y, .74), (x, y, 1.23), .012, CHROME, 6)
        for k in range(26): u = random.Random(k); m.ball((-.70 + u.random() * .9, u.uniform(-.28, .28), .84 + .05 * u.random()), .034, P((.80, .56, .25), .7), 6, fine=k % 2 > 0)
        m.lathe((.62, .16, .74), [(.10, 0), (.15, .10), (.16, .20), (.13, .24), (0, .25)], STEEL, 14); m.lathe((.62, -.20, .74), [(.12, 0), (.13, .20), (.11, .22), (0, .22)], P((.65, .10, .08), .4), 12); m.bar((.75, 0, .74), (.75, 0, 2.05), .016, CHROME, 7)
        m.lathe((.35, 0, 1.92), [(1.05, 0), (.7, .15), (.35, .23), (0, .26)], CLOTH, 12); m.lathe((.35, 0, 1.92), [(0, .245), (.35, .215), (.7, .135), (1.045, -.012)], CLOTH, 12, raw=True); m.bar((.75, 0, 2.0), (.35, 0, 2.17), .014, CHROME, 6)
    else:      # sacks and boxes under way
        q = random.Random(9)
        for k in range(8): m.put(sack(k), (-.62 + .42 * (k % 4), -.24 + .48 * (k // 4), .73), q.uniform(-.15, .15), .86, (0, 0))
        for k in range(3): m.put(sack(k + 3), (-.4 + .45 * k, .0, .98), 1.5 + q.uniform(-.2, .2), .86)
    m.lean = 0; return m

def sack(k=0): 
    m = Model('sack'); q = random.Random(k); c = q.choice([JUTE, WHITE, P((.72, .66, .52), .9), P((.80, .80, .74), .85)]); m.loft([oval((x, 0, .13 + .01 * math.sin(k + x * 9)), w, h, 10, 2.5) for x, w, h in ((-.40, .20, .05), (-.36, .34, .17), (-.18, .42, .25), (.10, .43, .26), (.32, .36, .20), (.38, .24, .06))], c); m.lean = 0; return m

def tractor():      # 35 to 45 horsepower: small wheels in front, tall ribbed ones behind
    m = Model('tractor'); Rf, Rr = .36, .68; f, r = 1.12, -.78; TR = P((.90, .88, .80), .4)
    for s in (-1, 1):
        m.wheel((f, s * .62, Rf), Rf, .17, 'disc', TR, 22, hub=.07); m.wheel((r, s * .70, Rr), Rr, .33, 'disc', TR, 28, hub=.12)
        for k in range(20): a = k * math.pi / 10; m.box((r + Rr * .985 * math.cos(a), s * (.70 + (.07 if k % 2 else -.07)), Rr + Rr * .985 * math.sin(a)), (.045, .19, .05), RUBBER, .006, ry(-a) @ rx(.5 * s * (1 if k % 2 else -1)), fine=k % 2 > 0)
        a = np.linspace(.35, 2.75, 10); m.sheet([[(r + (Rr + .08) * math.cos(t), s * y, Rr + (Rr + .08) * math.sin(t)) for y in (.52, .72, .90)][::s] for t in a], BODY, .02); m.plate([(r + (Rr + .07) * math.cos(t), Rr + (Rr + .07) * math.sin(t)) for t in a] + [(r - .30, .95), (r + .35, .95)], s * .515, s * .49, BODY)
        m.box((r - .52, s * .80, 1.22), (.05, .10, .08), RED, .01); m.box((f - .10, s * .30, 1.02), (.10, .13, .13), LAMP, .03); m.bar((f, 0, Rf), (f, s * .60, Rf), .04, DARK, 8)
        m.box((.02, s * .42, .50), (.46, .28, .03), DARK, .006)
    m.loft([oval((x, 0, z), w, h, 14, 4) for x, z, w, h in ((-.05, 1.05, .50, .50), (.30, 1.05, .54, .50), (.95, 1.0, .50, .46), (1.28, .97, .46, .42), (1.34, .96, .40, .36))], BODY); m.box((1.35, 0, .95), (.02, .34, .30), DARK, .01)
    for k in range(6): m.box((1.363, 0, .84 + .044 * k), (.012, .30, .012), CHROME, .002, fine=True)
    m.box((.55, 0, .62), (1.35, .30, .34), DARK, .03); m.box((-.55, 0, .68), (.95, .42, .42), DARK, .04); m.bar((r, -.55, Rr), (r, .55, Rr), .09, DARK, 10); m.box((1.36, 0, .62), (.10, .60, .16), P((.55, .10, .08), .5), .02)
    m.box((.55, .30, .72), (.42, .14, .20), ALLOY, .02); m.tube([(.62, -.24, 1.10), (.62, -.29, 1.35), (.62, -.29, 1.85), (.55, -.29, 1.93)], [.03, .045, .028, .028], DARK, 9)
    m.tube([(-.10, 0, 1.22), (-.32, 0, 1.46)], .022, DARK, 7); w = [(-.33 + .19 * math.cos(a) * .55, .19 * math.sin(a), 1.47 + .19 * math.cos(a) * .84) for a in np.linspace(0, 6.2832, 17)]; m.tube(w, .013, DARK, 6, caps=False)
    for a in (0, 2.09, 4.19): m.bar((-.33, 0, 1.47), (-.33 + .10 * math.cos(a), .18 * math.sin(a), 1.47 + .16 * math.cos(a)), .008, DARK, 4)
    m.box((-.78, 0, 1.08), (.44, .46, .09), SEAT, .03); m.box((-1.00, 0, 1.28), (.08, .44, .36), SEAT, .03, ry(-.15)); m.box((-.60, 0, .93), (.30, .30, .16), DARK, .02)
    for s in (-1, 1):
        for x in (-1.12, -.30): m.bar((x, s * .50, 1.25 if x < -1 else .95), (x, s * .52, 2.18), .018, DARK, 6)
    m.sheet([[(x, y, 2.24 - .06 * abs(y / .7) ** 2) for y in np.linspace(-.70, .70, 7)] for x in np.linspace(-1.45, .15, 6)], CLOTH, .012); m.lean = 0; return m

def trolley(load=1):      # behind the tractor: bricks, sand or cane
    m = Model('trolley%d' % load); R = .42
    for s in (-1, 1): m.wheel((-.25, s * .82, R), R, .22, 'disc', P((.7, .7, .68), .5), 22, hub=.08); m.plate([(-1.45, .82), (-1.45, 1.36), (1.45, 1.36), (1.45, .82)], s * .95, s * .925, BODY); 
    for s in (-1, 1):
        for k in range(7): m.box((-1.38 + .46 * k, s * .965, 1.09), (.05, .035, .56), P((.30, .31, .33), .5), .004)
        m.box((0, s * .965, 1.35), (2.94, .04, .05), P((.30, .31, .33), .5), .006); m.box((0, s * .40, .74), (3.0, .09, .14), RUST, .01)
    for x in (-1.45, 1.45): m.box((x, 0, 1.09), (.03, 1.88, .55), BODY, .006)
    m.box((0, 0, .82), (2.94, 1.90, .04), RUST, .005); m.bar((-.25, -.85, R), (-.25, .85, R), .05, DARK, 8); m.box((-.25, 0, .58), (.30, 1.1, .20), DARK, .02)
    for s in (-1, 1): m.bar((1.45, s * .40, .72), (2.35, 0, .55), .035, RUST, 6); m.box((-1.475, s * .80, .98), (.02, .10, .08), RED, .005)
    m.bar((1.70, .0, .60), (1.70, 0, .04), .03, STEEL, 7)
    q = random.Random(load)
    if load == 1:
        for x in range(12):
            for y in range(7):
                for z in range(3): 
                    if z == 2 and q.random() < .35: continue
                    if 0 < x < 11 and 0 < y < 6 and z < 1: continue
                    s = q.uniform(.8, 1.15); m.box((-1.30 + .235 * x + q.uniform(-.01, .01), -.78 + .26 * y, 1.20 + .115 * z), (.22, .245, .108), P((.58 * s, .24 * s, .15 * s), .92), .004, rz(q.uniform(-.06, .06)), fine=z < 2)
        m.box((0, 0, 1.13), (2.86, 1.82, .05), P((.42, .18, .12), .95), .004)
    else:
        G = [[(x, y, 1.16 + .46 * max(0, (1 - (x / 1.44) ** 4) * (1 - (y / .92) ** 4)) + .03 * math.sin(7 * x + 3 * y) * math.sin(5 * y)) for y in np.linspace(-.92, .92, 11)] for x in np.linspace(-1.43, 1.43, 15)]; m.sheet(G, P((.62, .56, .45), .97), .02)
    m.lean = 0; return m

def pickup():      # the small white load carrier: cab in front, a high sided bed behind
    m = Model('pickup'); R = .33; f, r = 1.42, -1.13; B = BODY
    for s in (-1, 1): m.wheel((f, s * .70, R), R, .19, 'disc', P((.75, .75, .75), .5), 24, hub=.09); m.wheel((r, s * .70, R), R, .19, 'disc', P((.75, .75, .75), .5), 24, hub=.09)
    # the cab as one skin: rings across, from the nose to its back
    def ring(x, zt, zb, wt, wb): return [(x, -wb, zb), (x, -wb, zb + .30), (x, -wb * .995, min(zt, 1.02)), (x, -wt, zt - .06), (x, -wt + .07, zt), (x, 0, zt + .015), (x, wt - .07, zt), (x, wt, zt - .06), (x, wb * .995, min(zt, 1.02)), (x, wb, zb + .30), (x, wb, zb)]
    m.loft([ring(2.18, .86, .42, .70, .74), ring(2.12, 1.00, .36, .73, .80), ring(1.72, 1.08, .36, .74, .82), ring(1.30, 1.10, .36, .74, .82)], B); m.loft([ring(1.62, 1.10, .60, .74, .82), ring(1.10, 1.70, .36, .66, .82), ring(.90, 1.78, .36, .66, .82), ring(.18, 1.78, .36, .66, .82), ring(.10, 1.72, .36, .65, .81)], B)
    m.sheet([[(x, y * w, z) for y in np.linspace(-1, 1, 9)] for x, z, w in ((1.60, 1.135, .66), (1.36, 1.41, .63), (1.125, 1.685, .60))], GLASS, .02)
    for s in (-1, 1):
        m.plate([(.26, 1.12), (.26, 1.62), (1.02, 1.62), (1.40, 1.12)], s * .80, s * .735, GLASS); m.box((.76, s * .826, 1.0), (.14, .015, .03), DARK, .004); m.box((1.34, s * .92, 1.20), (.05, .16, .13), DARK, .02); m.plate([(f + .40 * math.cos(t), R + .02 + .40 * math.sin(t)) for t in np.linspace(0, math.pi, 12)], s * .825, s * .60, DARK)
        m.plate([(f + .355 * math.cos(t), R + .355 * math.sin(t)) for t in np.linspace(0, 6.28, 22)[:-1]], s * .60, s * .56, DARK); m.box((2.185, s * .56, .80), (.05, .24, .14), LAMP, .03); m.box((2.165, s * .72, .78), (.05, .06, .11), AMBER, .015); m.box((-2.22, s * .70, .62), (.04, .10, .16), RED, .01); m.plate([(.20, .52), (.20, .55), (1.0, .55), (1.0, .52)], s * .828, s * .82, DARK)
        m.box((r, s * .72, .74), (.95, .28, .03), DARK, .006)
    m.box((2.19, 0, .78), (.03, .80, .14), DARK, .02); m.box((2.20, 0, .48), (.10, 1.58, .16), P((.16, .16, .17), .6), .04); m.box((2.255, 0, .50), (.008, .36, .12), RED, .003); m.box((-.55, 0, .52), (3.1, .70, .16), DARK, .02); m.bar((r, -.68, R), (r, .68, R), .05, DARK, 8)
    for s in (-1, 1): m.box((-1.08, s * .81, 1.02), (2.26, .035, .50), B, .008); [m.box((-2.12 + .42 * k, s * .835, 1.02), (.05, .03, .50), B, .006) for k in range(6)]; m.tube([(-2.16, s * .80, 1.27), (-2.16, s * .80, 1.60), (-.02, s * .80, 1.60), (-.02, s * .80, 1.27)], .018, DARK, 6); m.bar((-1.1, s * .80, 1.27), (-1.1, s * .80, 1.60), .016, DARK, 6)
    m.box((-1.08, 0, .78), (2.28, 1.64, .05), B, .006); m.box((-2.20, 0, 1.02), (.035, 1.62, .50), B, .008); m.box((.04, 0, 1.10), (.035, 1.60, .66), B, .008); m.box((-2.235, 0, .60), (.01, .36, .12), RED, .003)
    # a blue sheet tied over what it carries
    m.sheet([[(x, y, 1.30 + (.55 + .06 * math.sin(4 * x)) * max(0, 1 - abs((x + 1.08) / 1.08) ** 5) * max(0, 1 - abs(y / .82) ** 4) + .02 * math.sin(9 * x + 6 * y)) for y in np.linspace(-.81, .81, 13)] for x in np.linspace(-2.17, 0, 17)], P((.05, .20, .52), .5), .012); m.lean = 0; return m

def stall():      # bamboo, boards and a plastic sheet
    m = Model('stall'); q = random.Random(3)
    for x in (-1.15, 1.15):
        for y, h in ((-.70, 2.05), (.80, 2.35)): m.tube([(x, y, 0), (x + q.uniform(-.03, .03), y, h)], [.034, .027], BAMBOO, 7)
    for y, h in ((-.70, 2.0), (.80, 2.3)): m.bar((-1.4, y, h), (1.4, y, h), .026, BAMBOO, 6)
    for x in (-1.2, -.4, .4, 1.2): m.bar((x, -1.0, 1.97), (x, 1.15, 2.43), .018, BAMBOO, 5)
    m.sheet([[(x, y, 2.03 + (y + 1.05) * .205 + .03 * math.sin(2.7 * x) * math.sin(3 * y)) for y in np.linspace(-1.10, 1.20, 9)] for x in np.linspace(-1.5, 1.5, 11)], CLOTH, .008)
    m.sheet([[(x, -.76 - .02 * math.sin(6 * x), z) for x in np.linspace(-1.15, 1.15, 13)] for z in (.10, .9, 1.7, 2.0)], CLOTH, .006)
    for k in range(5): m.box((0, .33 + .16 * k, .74), (2.3, .15, .03), WOOD2, .005)
    for x in (-1.05, 0, 1.05):
        for y in (.32, .95): m.box((x, y, .36), (.06, .06, .73), WOOD, .006)
    m.sheet([[(x, 1.055 + .01 * math.sin(17 * x), z) for x in np.linspace(1.15, -1.15, 23)] for z in (.10, .40, .74)], P((.70, .68, .60), .9), .005)
    K = [(.75, .10, .08), (.28, .50, .12), (.85, .80, .70), (.88, .50, .08), (.36, .16, .30), (.55, .62, .20)]
    for k, c in enumerate(K): x = -.92 + .37 * k; m.lathe((x, .60, .755), [(.10, 0), (.165, .07), (.17, .08)], P((.45, .32, .20), .9), 12); [m.ball((x + .12 * math.cos(a) * t, .60 + .12 * math.sin(a) * t, .84 + .05 * (1 - t)), .038, P(tuple(min(1, v * u) for v in c), .5), 6, fine=i % 2 > 0) for i, (a, t, u) in enumerate([(i * 2.4, math.sqrt(i / 15), q.uniform(.8, 1.15)) for i in range(15)])]
    m.put(crate(), (-.75, .15, 0), .1); m.put(sack(2), (.70, -.2, 0), .4); m.lean = 0; return m

def crate(): 
    m = Model('crate'); C = P((.80, .80, .80), .5, 0, 1); w, d, h, t = .52, .36, .30, .014
    for k in range(4): z = .03 + .072 * k; [m.box((0, s * d / 2, z + .018), (w, t, .052), C, .003) for s in (-1, 1)]; [m.box((s * w / 2, 0, z + .018), (t, d, .052), C, .003) for s in (-1, 1)]
    for x in (-1, 1):
        for y in (-1, 1): m.box((x * w / 2, y * d / 2, h / 2), (.03, .03, h), C, .004)
    for x in (-.13, .13): [m.box((x, s * d / 2, h / 2), (.02, .02, h), C, .003) for s in (-1, 1)]
    m.box((0, 0, .02), (w - .02, d - .02, .02), C, .003); q = random.Random(1)
    for k in range(6):
        for j in range(4): m.lathe((-.21 + .084 * k, -.126 + .084 * j, .03), [(.034, 0), (.034, .16), (.014, .23), (.014, .27), (0, .275)], P(q.choice([(.05, .16, .07), (.10, .05, .03)]), .15), 6, fine=(k + j) % 2 > 0)
    m.lean = 0; return m

def chair():      # the moulded plastic one
    m = Model('chair'); C = P((.85, .85, .85), .42, 0, 1); m.sheet([[(x, y, .43 - .015 * math.cos(3 * x) - .02 * (1 - (y / .22) ** 2)) for y in np.linspace(-.22, .22, 7)] for x in np.linspace(-.20, .22, 6)], C, .014)
    for s in (-1, 1): m.tube([(.20, s * .20, .43), (.25, s * .25, 0)], [.022, .017], C, 6); m.tube([(-.18, s * .20, .43), (-.27, s * .23, 0)], [.022, .017], C, 6); m.tube([(-.20, s * .215, .42), (-.27, s * .225, .66), (-.33, s * .20, .84)], .018, C, 6); m.tube([(.22, s * .235, .43), (.20, s * .265, .64), (0, s * .27, .66), (-.27, s * .235, .66)], .016, C, 6, smooth=3)
    for k in range(5): m.box((-.265, -.13 + .065 * k, .64), (.012, .038, .38), C, .004, ry(-.22))
    m.box((-.325, 0, .83), (.02, .42, .07), C, .008, ry(-.22)); m.lean = 0; return m

def jars():      # blue water jars, two on two
    m = Model('jars'); C = P((.10, .30, .60), .12)
    for x, y, z in ((-.15, -.14, 0), (.15, -.14, 0), (-.15, .15, 0), (.15, .15, 0), (0, 0, .47)): m.lathe((x, y, z), [(0, 0), (.125, .0), (.135, .03), (.135, .10), (.126, .12), (.135, .14), (.135, .24), (.126, .26), (.135, .28), (.13, .34), (.06, .41), (.03, .43), (.03, .465), (0, .465)], C, 14); m.lathe((x, y, z + .45), [(.034, 0), (.034, .03), (0, .032)], P((.85, .85, .9), .4), 8)
    m.lean = 0; return m

def cylinder():      # cooking gas
    m = Model('cylinder'); C = P((.62, .06, .05), .42); m.lathe((0, 0, 0), [(.12, 0), (.125, .05), (.12, .05), (.155, .09), (.16, .14), (.16, .42), (.145, .50), (.08, .555), (.03, .57), (.03, .61), (0, .61)], C, 18); m.lathe((0, 0, .53), [(.095, 0), (.10, .12), (.092, .125), (.088, .0)], C, 14, arc=(.5, 5.8)); m.lathe((0, 0, .60), [(.022, 0), (.022, .05), (0, .052)], P((.70, .55, .20), .35, 1.), 8); m.lean = 0; return m

def drum():
    m = Model('drum'); C = P((.75, .75, .75), .45, 0, 1); m.lathe((0, 0, 0), [(0, .01), (.27, .01), (.29, .0), (.29, .02), (.28, .03), (.28, .28), (.292, .30), (.28, .32), (.28, .56), (.292, .58), (.28, .60), (.28, .86), (.29, .87), (.29, .89), (.275, .89), (.27, .872), (0, .872)], C, 20); m.lathe((.17, 0, .872), [(.03, 0), (.03, .02), (0, .02)], STEEL, 8); m.lean = 0; return m

def sacks():      # a heap in front of a grain shop; open ones in front
    m = Model('sacks'); q = random.Random(7)
    for z in range(4):
        for k in range(3 if z < 3 else 2): m.put(sack(z * 3 + k), (0, -.46 + .46 * k + (.2 if z == 3 else 0) + q.uniform(-.03, .03), .235 * z), q.uniform(-.08, .08), 1, (0, 0))
    for k, c in enumerate([(.86, .82, .70), (.78, .55, .18), (.45, .22, .12)]): y = -.50 + .50 * k; m.lathe((.72, y, 0), [(0, 0), (.17, .0), (.21, .08), (.20, .34), (.225, .40), (.205, .43), (.185, .40)], JUTE, 14); m.ball((.72, y, .38), 1, P(c, .95), 10, (.185, .185, .07))
    m.lean = 0; return m

def boxes():      # cardboard, stacked as the van left it
    m = Model('boxes'); q = random.Random(12); 
    for x, y, z, w, d, h in ((0, 0, 0, .50, .60, .42), (.02, .62, 0, .46, .50, .36), (0, .05, .42, .44, .50, .32), (.03, .60, .36, .40, .42, .30), (.0, .10, .74, .36, .36, .24), (.46, .30, 0, .36, .44, .30)):
        s = q.uniform(.85, 1.1); t = rz(q.uniform(-.12, .12)); m.box((x, y, z + h / 2), (w, d, h), P((.60 * s, .45 * s, .29 * s), .9), .006, t); m.box((x, y, z + h / 2), (.055, d + .004, h + .004), P((.68, .58, .40), .45), .004, t)
    m.lean = 0; return m

def pots():      # steel and clay pots, buckets and a broom
    m = Model('pots'); S = CHROME; clay = P((.56, .27, .16), .85); pot = [(.0, 0), (.09, .0), (.16, .07), (.175, .14), (.13, .22), (.085, .25), (.10, .285), (.092, .285), (.075, .25)]
    for k, (x, y, z, p, s) in enumerate([(0, 0, 0, clay, 1.1), (0, .38, 0, clay, 1), (0, .74, 0, clay, .9), (0, .18, .30, clay, .85), (.36, .05, 0, S, 1), (.36, .42, 0, S, .9), (.36, .22, .27, S, .75)]): m.lathe((x, y, z), [(a * s, b * s) for a, b in pot], p, 16)
    for k, c in enumerate([(.10, .30, .62), (.62, .10, .10), (.12, .42, .18)]): m.lathe((.36, .78, .05 * k), [(0, .005), (.10, 0), (.145, .24), (.155, .245), (.15, .25), (.138, .24), (.095, .012)], P(c, .4), 14)
    m.tube([(-.15, .95, 0), (-.18, .97, 1.0)], .013, BAMBOO, 5); m.lean = 0; return m

def rack():      # clothes on a rail outside a shop
    m = Model('rack'); q = random.Random(5)
    for x in (-.75, .75): m.bar((x, 0, .05), (x, 0, 1.62), .014, CHROME, 7); m.bar((x, -.28, .05), (x, .28, .05), .014, CHROME, 7)
    m.bar((-.8, 0, 1.62), (.8, 0, 1.62), .014, CHROME, 7); COL = [(.62, .08, .12), (.12, .22, .48), (.85, .82, .76), (.82, .55, .10), (.10, .32, .24), (.45, .12, .36), (.10, .10, .12), (.80, .36, .42)]
    for k in range(12):
        x = -.68 + .124 * k; L = q.uniform(.75, 1.15); c = P(COL[k % 8], .95); m.sheet([[(x + .02 * math.sin(9 * t + k) * (1 - z), .24 * t * w, 1.56 - L * z) for t in np.linspace(-1, 1, 6)] for z, w in ((0, .35), (.08, .95), (.3, .85), (.7, .95), (1, 1.05))], c, .02)
    m.lean = 0; return m

def bricks():
    m = Model('bricks'); q = random.Random(2)
    for z in range(6):
        for x in range(6):
            for y in range(3):
                if z == 5 and q.random() < .45: continue
                s = q.uniform(.78, 1.12); m.box((.23 * x - .57, .24 * y - .24, .04 + .078 * z), (.222, .11 if False else .232, .072), P((.60 * s, .26 * s, .16 * s), .93), .004, rz(q.uniform(-.03, .03)))
    for k in range(9): m.box((q.uniform(.9, 1.3), q.uniform(-.5, .5), .036), (.23, .11, .072), P((.58, .25, .16), .93), .004, rz(q.uniform(0, 3)))
    m.lean = 0; return m

def heap():      # sand or gravel by the way
    m = Model('heap'); a = np.linspace(0, 2 * math.pi, 23); rs = np.linspace(0, 1, 8); G = [[(1.5 * t * math.cos(w) * (1 + .12 * math.sin(3 * w)), 1.15 * t * math.sin(w) * (1 + .10 * math.cos(2 * w)), .74 * (1 - t) ** 1.15 + .02 * math.sin(11 * w + 9 * t) - .02) for w in a] for t in rs]; m.sheet(G, P((.64, .58, .48), .98), .02); m.lean = 0; return m

def hay():      # the tall round stack beside farm houses
    m = Model('hay'); H = P((.66, .54, .28), 1.0); prof = [(1.0, 0), (1.22, .35), (1.42, .95), (1.50, 1.4), (1.30, 1.9), (.90, 2.45), (.45, 2.95), (.10, 3.25)]; R = []
    for r, z in prof: R.append([(r * (1 + .05 * math.sin(5 * w + 3 * z) + .03 * math.sin(11 * w + z)) * math.cos(w), r * (1 + .05 * math.sin(5 * w + 3 * z)) * math.sin(w), z + .04 * math.sin(7 * w)) for w in np.linspace(0, 2 * math.pi, 21)[:-1]])
    m.loft(R, H); m.bar((0, 0, 3.1), (0, 0, 3.7), .04, WOOD, 6); m.lean = 0; return m

def dung(): m = Model('wood'); q = random.Random(8); [m.tube([(-.7 + q.uniform(-.1, .1), -.4 + .13 * (k % 7), .06 + .11 * (k // 7)), (.7 + q.uniform(-.15, .15), -.4 + .13 * (k % 7) + q.uniform(-.05, .05), .06 + .11 * (k // 7))], q.uniform(.035, .06), P(tuple(c * q.uniform(.7, 1.1) for c in WOOD.rgb), .92), 6) for k in range(35)]; m.lean = 0; return m

def pump():      # the hand pump every yard and corner has, on its concrete slab
    m = Model('pump'); C = P((.12, .32, .22), .5); m.box((.2, 0, .03), (1.5, 1.1, .10), P((.52, .51, .48), .95), .02); m.lathe((0, 0, .05), [(.09, 0), (.09, .03), (.035, .04), (.035, .55), (.075, .56), (.08, .80), (.085, .82), (.05, .86), (.02, .88), (0, .88)], C, 12); m.tube([(.05, 0, .72), (.20, 0, .72), (.26, 0, .62)], [.03, .026, .03], C, 8); m.bar((0, 0, .85), (0, 0, 1.0), .01, STEEL, 6); m.tube([(.04, 0, 1.0), (-.12, 0, 1.03), (-.45, 0, .82), (-.62, 0, .55)], .015, C, 7, smooth=3); m.bar((-.06, 0, .84), (-.08, 0, 1.02), .014, C, 6); m.lathe((.32, 0, .08), [(0, .005), (.10, 0), (.145, .24), (.155, .245), (.138, .24), (.095, .012)], P((.12, .32, .62), .4), 14); m.lean = 0; return m

def bloom(name, c1, c2):      # the flowers on a planted bush, of 1 m across and 1 m high
    m = Model(name); q = random.Random(4)
    for k in range(46):
        a, t = q.random() * 6.283, q.uniform(.05, 1); r = .40 + .13 * math.sin(3 * a) * math.sin(4 * t); z = .30 + .78 * t; w = r * math.sqrt(max(.05, 1 - (t * .92) ** 2)); s = q.uniform(.7, 1.1)
        for j in range(3): c = tuple(u + (v - u) * q.random() for u, v in zip(c1, c2)); m.ball((w * math.cos(a) + q.gauss(0, .028), w * math.sin(a) + q.gauss(0, .028), z + q.gauss(0, .022)), .030 * s, P(c, .8), 5, (1, 1, .7), fine=j > 0)
    m.lean = 0; return m

def leaf(m, pts, w, paint, sag=.18, cut=0, q=None):      # a long leaf along pts, w wide at each point, its two halves hanging from the rib; cut: torn into so many strips a side
    pts = np.asarray(pts, float); t = np.gradient(pts, axis=0); t /= np.linalg.norm(t, axis=1)[:, None]; side = np.cross(t, (0, 0, 1)); side /= np.linalg.norm(side, axis=1)[:, None] + 1e-9; up = np.cross(side, t)
    for s_ in (-1, 1):
        if not cut: G = [[p, p + side[k] * s_ * w[k] * .55 - up[k] * w[k] * sag * .35, p + side[k] * s_ * w[k] - up[k] * w[k] * sag] for k, p in enumerate(pts)]; m.sheet(G if s_ > 0 else [r[::-1] for r in G], paint, .012); continue
        for j in range(cut):      # leaflets
            u = (j + .5) / cut * (len(pts) - 1); k = min(len(pts) - 2, int(u)); f = u - k; a = pts[k] * (1 - f) + pts[k + 1] * f; l = (w[k] * (1 - f) + w[k + 1] * f) * (q.uniform(.85, 1.1) if q else 1); d = side[k] * s_ * .80 + t[k] * .55; d /= np.linalg.norm(d); e = t[k] * .034 * (1 + l); mid = a + d * l * .55 - np.array([0, 0, l * sag * .5]); end = a + d * l - np.array([0, 0, l * sag * 1.9])
            m.add([a - e, a + e, mid + e * 1.15, mid - e * 1.15, end], [[0, 1, 2, 3], [3, 2, 4], [3, 2, 1, 0], [4, 2, 3]], paint)

def palm():      # a tall palm as in the yards there: a thin ringed stem, a ball of long leaves
    m = Model('palm'); q = random.Random(7); H = 7.4; stem = [(.22 * math.sin(z * .42), .10 * math.sin(z * .6), z) for z in np.linspace(-.1, H, 9)]; m.tube(stem, [.24, .19, .165, .155, .15, .145, .14, .145, .17], P((.44, .38, .31), .95), 8); top = np.array(stem[-1])
    for k in range(19):
        a = k * 2.39996; e = 1.25 - 1.75 * (k / 18) ** 1.15; L = q.uniform(2.5, 3.1); pts = [top]; d = e
        for i in range(6): pts.append(pts[-1] + np.array([math.cos(a) * math.cos(d), math.sin(a) * math.cos(d), math.sin(d)]) * L / 6); d -= .23 + .05 * (k % 3)
        g = q.uniform(.85, 1.12); old = k > 16; col = P((.42 * g, .34 * g, .20 * g), .9) if old else P((.20 * g, .32 * g, .13 * g), .72); m.tube(pts, [.045, .04, .032, .026, .02, .014, .008], P((.36, .40, .20), .8), 3, caps=False); leaf(m, pts[1:], [.55, .72, .74, .62, .42, .16], col, .30, 13, q)
    m.lean = 0; return m

def banana():      # a clump of banana plants beside a house
    m = Model('banana'); q = random.Random(3)
    for (x, y, h) in ((0, 0, 2.7), (.75, .35, 2.1), (-.55, .6, 2.3), (.1, -.75, 1.6)):
        m.tube([(x, y, -.05), (x + .03, y, h * .5), (x + .05, y + .03, h)], [.15, .12, .075], P((.44, .46, .24), .8), 7); b = q.uniform(0, 6)
        for k in range(7):
            a = b + k * 2.4; d = 1.25 - .10 * k; L = q.uniform(1.6, 2.1) * h / 2.5; pts = [np.array([x + .05, y + .03, h - .06 * k])]
            for i in range(5): pts.append(pts[-1] + np.array([math.cos(a) * math.cos(d), math.sin(a) * math.cos(d), math.sin(d)]) * L / 5); d -= .32 + .06 * (k % 3)
            g = q.uniform(.85, 1.15); leaf(m, pts[1:], [.10, .27, .30, .25, .05], P((.34 * g, .50 * g, .17 * g), .55), .55)
    m.lean = 0; return m

ALL = [palm, banana, lambda: bloom('bloom_yellow', (.95, .72, .04), (.98, .84, .12)), lambda: bloom('bloom_pink', (.80, .10, .38), (.90, .28, .52)), erick, motorbike, scooter, bicycle, lambda: cart('fruit'), lambda: cart('pani'), lambda: cart('load'), tractor, lambda: trolley(1), lambda: trolley(2), pickup, stall, crate, chair, jars, cylinder, drum, sacks, boxes, pots, rack, bricks, heap, hay, dung, pump]
