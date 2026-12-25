# Writes the trees' list the game reads: sizes from cards.json, the rest kept as it stands.   python3 list.py cards.json trees.json
import json, sys
c, f = json.load(open(sys.argv[1])), sys.argv[2]; j = json.load(open(f))
j['note'] = 'The trees near the road: grown and pictured by tools/vegetation/trees2 (Dec 22), from the crowns of the first Infinigen trees.'
j['pictures'] = {'leaves': {'size': 2048, 'cut': True}, 'bark_pine': {'size': 1024, 'wrap': True}, 'bark_broad': {'size': 1024, 'wrap': True}, 'bark_sal': {'size': 1024, 'wrap': True}, 'cards': {'size': 2048, 'cut': True}}
for v in j['variants']:
    v.pop('lod', None); v.pop('imposter', None); v.update(c[v['id']]); v['glb'] = v['id'] + '.glb'; v['bark'] = v['kind'] if v['kind'] in ('pine', 'sal') else 'broad'
json.dump(j, open(f, 'w'), indent=1); open(f, 'a').write('\n')
