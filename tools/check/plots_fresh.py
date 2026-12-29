"""A second sample, drawn before the next state was seen, at places nobody was told about: plots_new.py, 1c0e844 (job 027-check). Digits: kind, height within a floor, color family.
Not for the builder: a sample that has been pointed at no longer says how the whole road is. Left out: a car or the photo's own edge in the way (21280, 16935, 17335, 17735, 26760)"""
C = '''28411 110 28495 111 28579 110 28663 100 28747 110 28831 111 28915 111 28999 110 29083 110 29167 111 29251 110 29335 111 29419 100
31021 100 31105 010 31189 110 31273 111 31357 110 31441 111 31525 111 31609 111'''
H = '''16035 110 16235 111 16435 001 16635 000 16835 000 17035 110 17235 110 17435 111 17635 000 17835 110 18035 000 18235 110 18435 111 21480 111 21680 111 21880 000 22080 111 22280 111 22480 000
22680 111 22880 111 23060 111 23260 111 23460 111 23660 111 23860 110 24060 111 24260 111 24460 110 24660 111 24860 110 25060 110 25260 111 25460 111 25660 000 25860 110 26060 111 26260 111 26460 110
26660 110 26860 101 27200 111 27400 110 27600 000 27800 111 28000 110 28200 110 16135 111 16535 110 18135 111 23160 111 23560 110 23960 100 24360 110 24760 111 25160 110 25560 110 25960 100 26360 110'''
if __name__ == '__main__':
    from plots_seen import rd
    from untouched import T
    for n, t in (('center', C), ('highway', H), ('both', C + ' ' + H)):
        r = rd(t); k = len(r); print(n, k, 'kind/height/color', [sum(x[i] for x in r) for i in (1, 2, 3)], 'all three', sum(all(x[1:]) for x in r), 'points %.0f' % (100 * sum(sum(x[1:]) for x in r) / 3 / k))
    r = [x for x in rd(C + ' ' + H) if not any(a <= x[0] <= b for a, b in T)]; k = len(r); print('outside stretches handed over', k, 'all three', sum(all(x[1:]) for x in r), 'points %.0f' % (100 * sum(sum(x[1:]) for x in r) / 3 / k))
