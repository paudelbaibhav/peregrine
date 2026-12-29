"""What the tools of a province share: where its data lies, its own metres, and the packed file the game reads.
All places are metres east and north of O in UTM zone 44N (EPSG:32644). RAW holds what fetch.py brought, OUT the steps in between."""
import collections, json, math, os, pickle, zlib
import numpy as np, pyarrow.parquet as pq, shapely
from pyproj import Transformer

RAW, OUT = os.environ.get('RAW', '/tmp/sp'), os.environ.get('OUT', '/tmp/sp/steps')
HERE = os.path.dirname(os.path.abspath(__file__))
OX, OY = 457500., 3182000.      # one middle for all of Nepal: whatever is built from here fits to the centimetre
# which stretch of highway: everything that only one place knows stands in stretches/<name>.json. Without STRETCH it is the first road, whose own places still stand in the scripts
STRETCH = os.environ.get('STRETCH'); S_ = json.load(open(f'{HERE}/stretches/{STRETCH}.json')) if STRETCH else None
GAME = os.path.join(HERE, '..', '..', 'worlds', STRETCH or 'sudurpashchim')
X0, Y0, X1, Y1 = map(float, S_['bounds']) if S_ else (-5120., -9216., 7168., 18432.)      # the land you can drive on
T = Transformer.from_crs(4326, 32644, always_xy=True)
os.makedirs(OUT, exist_ok=True); os.makedirs(GAME, exist_ok=True)


def to_local(c): return np.column_stack(T.transform(c[:, 0], c[:, 1])) - [OX, OY]


def read(name):
    t = pq.read_table(f'{RAW}/{name}.parquet')
    return t, shapely.transform(shapely.force_2d(shapely.from_wkb(t['geometry'].to_numpy(zero_copy_only=False))), to_local)


def name_of(t): return [(n or {}).get('primary') for n in t['names'].to_pylist()]
def keep(name, thing): pickle.dump(thing, open(f'{OUT}/{name}.pkl', 'wb'))
def kept(name): return pickle.load(open(f'{OUT}/{name}.pkl', 'rb'))


def pack(path, head, arrays):
    """One file: 'PRV1', the length of the head, the head (JSON: what each array is and where it starts), the arrays; all of it deflated."""
    body, at, info = [], 0, {}
    for k, a in arrays.items():
        a = np.ascontiguousarray(a); pad = -at % 8; body.append(b'\0' * pad); at += pad
        info[k] = [a.dtype.str[1:], at, a.size]; body.append(a.tobytes()); at += a.nbytes
    h = json.dumps({**head, 'arrays': info}, ensure_ascii=False, separators=(',', ':')).encode(); h += b' ' * (-(len(h) + 8) % 8)
    raw = b'PRV1' + len(h).to_bytes(4, 'little') + h + b''.join(body); z = zlib.compress(raw, 9)
    open(path, 'wb').write(z); print(os.path.basename(path), 'raw', len(raw), 'packed', len(z)); return len(z)
