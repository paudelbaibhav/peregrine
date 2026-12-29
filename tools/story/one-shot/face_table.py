"""Makes the table that carries ARKit's 52 named face shapes over to the 383 face numbers of Google's GNM v4, from Google's own files only (Apache 2.0), and checks it.
  python face_table.py <gnm_head.npz> <gnm_openxr_head.npz> <gnm_body.npz> <out.npz> [other_table.npz to compare with, B (52, 383)]
Google ships a head with 68 named shapes (OpenXR) beside the one with 383 numbers. Both are the same head, so every named shape is written in the 383 numbers by least squares. ARKit's names are laid over OpenXR's by hand (MAP).
Prints, for each shape, how many millimetres are lost, and stops with an error if the files don't fit each other."""
import sys, numpy as np
ARKIT = "browDownLeft browDownRight browInnerUp browOuterUpLeft browOuterUpRight cheekPuff cheekSquintLeft cheekSquintRight eyeBlinkLeft eyeBlinkRight eyeLookDownLeft eyeLookDownRight eyeLookInLeft eyeLookInRight eyeLookOutLeft eyeLookOutRight eyeLookUpLeft eyeLookUpRight eyeSquintLeft eyeSquintRight eyeWideLeft eyeWideRight jawForward jawLeft jawOpen jawRight mouthClose mouthDimpleLeft mouthDimpleRight mouthFrownLeft mouthFrownRight mouthFunnel mouthLeft mouthLowerDownLeft mouthLowerDownRight mouthPressLeft mouthPressRight mouthPucker mouthRight mouthRollLower mouthRollUpper mouthShrugLower mouthShrugUpper mouthSmileLeft mouthSmileRight mouthStretchLeft mouthStretchRight mouthUpperUpLeft mouthUpperUpRight noseSneerLeft noseSneerRight tongueOut".split()
two = lambda n: [n + '_l', n + '_r']; side = {'browDown': 'brow_lowerer', 'browOuterUp': 'outer_brow_raiser', 'cheekSquint': 'cheek_raiser', 'eyeBlink': 'eyes_closed', 'eyeSquint': 'lid_tightener', 'eyeWide': 'upper_lid_raiser', 'mouthDimple': 'dimpler', 'mouthFrown': 'lip_corner_depressor', 'mouthLowerDown': 'lower_lip_depressor', 'mouthPress': 'lip_pressor', 'mouthSmile': 'lip_corner_puller', 'mouthStretch': 'lip_stretcher', 'mouthUpperUp': 'upper_lip_raiser', 'noseSneer': 'nose_wrinkler'}
MAP = {'browInnerUp': two('inner_brow_raiser'), 'cheekPuff': two('cheek_puff'), 'jawForward': ['jaw_thrust'], 'jawLeft': ['jaw_sideways_left'], 'jawRight': ['jaw_sideways_right'], 'jawOpen': ['jaw_drop'], 'mouthClose': ['lips_toward'], 'mouthFunnel': ['lip_funneler_lb', 'lip_funneler_lt', 'lip_funneler_rb', 'lip_funneler_rt'], 'mouthLeft': ['mouth_left'], 'mouthRight': ['mouth_right'], 'mouthPucker': two('lip_pucker'), 'mouthRollLower': ['lip_suck_lb', 'lip_suck_rb'], 'mouthRollUpper': ['lip_suck_lt', 'lip_suck_rt'], 'mouthShrugLower': ['chin_raiser_b'], 'mouthShrugUpper': ['chin_raiser_t'], 'tongueOut': ['tongue_out']}
for a, b in side.items(): MAP[a + 'Left'], MAP[a + 'Right'] = [b + '_l'], [b + '_r']
LOOK = [n for n in ARKIT if n.startswith('eyeLook')]      # the eyes are turned by their joints, not by these numbers
def main(head, xr, body, out, other=None):
    H, X, B = np.load(head), np.load(xr), np.load(body); names = lambda d, k: [str(n) for n in d[k]]; hn, xn, bn = names(H, 'expression_names'), names(X, 'expression_names'), names(B, 'expression_names')
    print('head', len(hn), 'numbers; named shapes', len(xn), '; body', len(bn), 'numbers')
    if hn != bn: sys.exit('STOP: the head and the body do not name their face numbers alike')
    Hv, Xv, Bv = (d['template_vertex_positions'].astype(np.float64) for d in (H, X, B)); E, S = H['expression_basis'].astype(np.float64), X['expression_basis'].astype(np.float64)
    if Hv.shape != Xv.shape or np.abs(Hv - Xv).max() > 1e-3: sys.exit(f'STOP: the two heads are not the same mesh {Hv.shape} {Xv.shape}')
    from scipy.spatial import cKDTree      # do the same numbers move the body's face as they move the head's?
    hc = Hv - Hv[0]; best = None      # (the head stands elsewhere than the body's: find the shift by the eyes' joints if they are named, else by the mean of the nearest points)
    jn = lambda d: names(d, 'joint_names'); shift = np.zeros(3)
    for n in ('left_eye', 'right_eye'):
        if n in jn(H) and n in jn(B): shift += (B['template_joint_positions'][jn(B).index(n)] - H['template_joint_positions'][jn(H).index(n)]) / 2
    d, k = cKDTree(Bv).query(Hv + shift); near = d < 2e-3; print('head points found on the body within 2 mm:', int(near.sum()), 'of', len(Hv))
    if near.sum() > 1000:
        r = [np.corrcoef(E[i][near].ravel(), B['expression_basis'][i][k[near]].ravel())[0, 1] for i in (0, 100, 200, 210)]; print('same movement on head and body, four numbers looked at (1 = the same):', np.round(r, 3))
        if min(r) < .9: print('WARNING: the body\'s face moves otherwise than the head\'s; use the body table below only after looking at it')
    A = E.reshape(len(E), -1); G = A @ A.T + np.eye(len(E)) * 1e-9 * np.trace(A @ A.T) / len(E); C = np.linalg.solve(G, A @ S.reshape(len(S), -1).T).T      # (68, 383)
    lost = np.linalg.norm((C @ A - S.reshape(len(S), -1)).reshape(len(S), -1, 3), axis=2); size = np.linalg.norm(S, axis=2); T = np.zeros((52, len(E)))
    for i, n in enumerate(ARKIT):
        if n in LOOK: continue
        miss = [m for m in MAP[n] if m not in xn]
        if miss: print('NOT THERE', n, miss); continue
        for m in MAP[n]: T[i] += C[xn.index(m)]
        j = [xn.index(m) for m in MAP[n]]; print(f'{n:20} moves {size[j].max() * 1000:6.2f} mm, lost at most {lost[j].max() * 1000:5.2f} mm')
    np.savez(out, names=np.array(ARKIT), B=T, openxr_names=np.array(xn), openxr=C); print('written', out)
    if other:
        O = np.load(other, allow_pickle=True); on = [str(n) for n in O['names']]; print('\nagainst the other table (1 = the same shape):')
        for i, n in enumerate(ARKIT):
            if n in LOOK or n not in on: continue
            a, b = T[i] @ A, O['B'][on.index(n)].astype(float) @ A; c = a @ b / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-12); print(f'{n:20} {c:5.2f}', '  <- look at this one' if c < .6 else '')
if __name__ == '__main__': main(*sys.argv[1:])
