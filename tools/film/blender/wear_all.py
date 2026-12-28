"""Puts everybody's clothes on once, standing and sitting: python3 wear_all.py name[:sit] ..."""
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from person import *; import people, wardrobe
for a in sys.argv[1:]: n, _, b = a.partition(':'); p = Person(n, people.P[n]); p.act(dict(at=(0, 0, 0, 0), base=b or 'stand')); wardrobe.wear(p, 0., b or 'stand')
