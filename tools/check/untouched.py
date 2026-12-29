"""Did the houses get better, or only the plots I had handed over? The sample split: plots inside stretches that my lists gave the builder after the first count, and the rest"""
import plots_seen as a, plots_seen2 as b
T = [(28370, 28715), (28105, 28335), (29035, 29085), (17265, 17715), (21225, 21255), (21920, 21940), (22115, 22135), (22315, 22350)]
if __name__ == "__main__": pass
A = {r[0]: r[1:] for r in a.rd(a.C + ' ' + a.H)}; B = {r[0]: r[1:] for r in a.rd(b.C + ' ' + b.H)}; assert A.keys() == B.keys()
for n, f in (('handed over', True), ('the rest', False)):
    K = [s for s in A if any(x <= s <= y for x, y in T) == f]
    for nm, D in (('before', A), ('after', B)): print(n, len(K), nm, 'kind/height/color', [sum(D[s][i] for s in K) for i in range(3)], 'all three', sum(all(D[s]) for s in K), 'points %.0f' % (100 * sum(sum(D[s]) for s in K) / 3 / len(K)))
