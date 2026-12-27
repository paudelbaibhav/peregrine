"""Who sits beside you, and what they wear. Colours as they are seen in daylight (sRGB); skin, hair and cloth of the twelve drawings (story/faces), and of the others who are only a voice on the road."""
SKIN = {'fair': '#c08a63', 'mid': '#a86f49', 'brown': '#8d5938', 'old': '#a3694a'}
W = dict
PEOPLE = {
  # the drawn ones
  'aama':    W(hair='bun', hairc='#1d1613', skin='mid', bindi='#8e1f1c', wide=.95, bust=1, sleeve=.92, over='cardigan', overc='#76777d', topc='#1f7f7d', legs='skirt', legsc='#20605f', shoes='#4a3428'),
  'bikram':  W(hair='short', hairc='#a9a8a5', skin='mid', moustache='#b9b7b2', big=1.06, belly=1.12, over='jacket', overc='#2c3444', topc='#e4e6ea', collar=1, tie='#1f2f5c', legsc='#2a3140', shoes='#17130f'),
  'kancha':  W(hair='curly', hairc='#17120f', skin='brown', over='jacket', overc='#27407e', topc='#c9bfa8', legsc='#27407e', shoes='#2a2320'),
  'dawa':    W(hair='short', hairc='#15110f', skin='mid', hat='topi', hatc='#a8413c', hat2='#e8dcc4', over='jacket', overc='#4b3a30', topc='#efe6d0', collar=1, garland=('#e08a12', '#c9560b'), legsc='#e2d6bd', shoes='#241c17'),
  'pema':    W(hair='braids', hairc='#6d6866', skin='old', old=1, wide=.98, bust=1, bindi='#8e1f1c', over='shawl', overc='#5a2f3e', over2='#2e4a63', topc='#2b3350', beads=('#b5432f', '#2f8c8a'), legs='skirt', legsc='#33294a', shoes='#3a2c25'),
  'mangal':  W(hair='short', hairc='#1b1512', skin='brown', big=1.03, over='jacket', overc='#5d613b', topc='#3c4029', legsc='#4d4a35', shoes='#2f261d'),
  'nirmala': W(hair='bun', hairc='#5b5653', skin='mid', old=1, wide=.95, bust=1, over='cardigan', overc='#23335c', topc='#e9eef5', collar=1, legs='skirt', legsc='#e2e8f0', shoes='#d8d8d6'),
  'binu':    W(hair='long', hairc='#201612', skin='mid', wide=.93, bust=1, sleeve=.95, topc='#d99a1f', legsc='#2f4468', shoes='#d9d2c6', phones='#1d1e20'),
  # the voices on the road
  'granny':  W(hair='bun', hairc='#8d8884', skin='old', old=1, wide=.96, bust=1, hat='scarf', hatc='#8c2f36', hat2='#d9a441', over='shawl', overc='#8a7a66', over2='#6a4a3a', topc='#5b2a34', legs='skirt', legsc='#3b2f4c', shoes='#3a2c25', lap='bag', bagc='#b08a4f'),
  'uncle':   W(hair='short', hairc='#6f6b68', skin='brown', old=1, moustache='#8a8581', hat='topi', hatc='#8a3f47', hat2='#e7dcc6', over='vest', overc='#4a3a30', topc='#d9d3c4', legsc='#8b8272', shoes='#2a211b'),
  'guest':   W(hair='curly', hairc='#231915', skin='mid', topc='#c8642c', legsc='#4a5668', shoes='#cfcac0', lap='bag', bagc='#3d5a4c'),
  'sister':  W(hair='bun', hairc='#1a1412', skin='mid', wide=.94, bust=1, bindi='#8e1f1c', over='sari', overc='#b3352f', over2='#d9a441', topc='#7c1f2b', legs='skirt', legsc='#b3352f', shoes='#4a3428', lap='bag', bagc='#d8a02c'),
}
