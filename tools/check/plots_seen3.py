"""The third look, b7f0d34 (job 028-check). Digits: kind, height within a floor, color family. Not for the builder: a sample that has been pointed at no longer says how the whole road is.
C, H: the 80 fresh plots of plots_fresh.py once more. T3: a third sample (plots_third.py) of 45 plots nobody was told about, before (1c0e844) and after.
32 of the 125 stand in the run under a grey sky as well (plots_grey.py); their colors were judged there, which changed one of them (21380, 0 to 1)."""
C = '''28411 110 28495 111 28579 111 28663 110 28747 110 28831 111 28915 111 28999 111 29083 111 29167 111 29251 110 29335 111 29419 100
31021 110 31105 010 31189 110 31273 111 31357 111 31441 110 31525 111 31609 110'''
H = '''16035 110 16235 111 16435 001 16635 000 16835 000 17035 111 17235 110 17435 111 17635 000 17835 111 18035 000 18235 111 18435 110 21480 111 21680 111 21880 000 22080 111 22280 111 22480 000
22680 111 22880 111 23060 111 23260 111 23460 111 23660 111 23860 110 24060 111 24260 111 24460 110 24660 111 24860 110 25060 111 25260 111 25460 111 25660 000 25860 110 26060 111 26260 111 26460 110
26660 110 26860 101 27200 111 27400 110 27600 010 27800 111 28000 110 28200 111 16135 110 16535 110 18135 111 23160 111 23560 110 23960 100 24360 111 24760 111 25160 110 25560 110 25960 100 26360 110'''
T3 = '''28453 111 110 28537 111 111 28621 110 110 28705 111 111 28789 111 111 28873 110 110 28957 110 111 29041 110 111 29125 110 110 29209 110 110 29293 111 111 29377 111 111
31063 111 111 31147 110 110 31231 111 111 31315 110 111 31399 111 111 31483 110 111 31567 111 110 31651 111 111
16335 111 111 17135 110 110 17935 110 111 18335 110 111 23360 111 111 23760 110 110 24160 111 111 24560 111 111 24960 010 010 25360 000 000 25760 010 010 26160 111 111
21380 110 111 21580 111 111 21980 111 111 22180 010 010 22380 110 110 22580 101 101 22780 111 111 27300 111 111 27500 111 110 27700 010 010 27900 111 111 28100 111 111 28300 111 111'''
if __name__ == '__main__':
    import plots_fresh as f; from plots_seen import rd; from untouched import T
    w = T3.split(); a3 = [(int(w[i]), *map(int, w[i + 1])) for i in range(0, len(w), 3)]; b3 = [(int(w[i]), *map(int, w[i + 2])) for i in range(0, len(w), 3)]
    def say(n, r): k = len(r); print(f'{n:44}', k, 'kind/height/color', [sum(x[i] for x in r) for i in (1, 2, 3)], 'all three', sum(all(x[1:]) for x in r), 'points %.1f' % (100 * sum(sum(x[1:]) for x in r) / 3 / k))
    far = lambda r: [x for x in r if not any(a <= x[0] <= b for a, b in T)]
    F0, F1 = rd(f.C + ' ' + f.H), rd(C + ' ' + H); assert [x[0] for x in F0] == [x[0] for x in F1]
    for n, r in (('80 fresh, before', F0), ('80 fresh, now', F1), ('third sample, before', a3), ('third sample, now', b3), ('125, before', F0 + a3), ('125, now', F1 + b3), ('125 outside stretches handed over, before', far(F0 + a3)), ('125 outside stretches handed over, now', far(F1 + b3)), ('center, now', [x for x in F1 + b3 if x[0] > 28390]), ('highway, now', [x for x in F1 + b3 if x[0] < 28390])): say(n, r)
