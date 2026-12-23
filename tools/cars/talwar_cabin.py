"""The Talwar's cabin in numbers (cabin.py builds it): low and dark, the driver lying back, a brow over one large rev counter, a screen on the slim
bridge to the console, one-piece bucket seats, seams and small parts in the car's own colour."""
from types import SimpleNamespace
import numpy as np
C = SimpleNamespace(
    tilt=12, at=(.12, -.235, .02), eye=(-.248, .35, .913), inner=.032, floor=.142, paddles=True, accent='Sabre_Accent', shell='Sabre_Carbon', stripe='Sabre_SuedeDark', belts=False, paint='#ff8a1e',
    # the steering wheel: hub (half width, half height, corner), arms (from, to, half width at each), thumb pods
    wheel=dict(hub=(.050, .044, .020), flat_top=.176, arms=[((.045, .010), (.180, .016), .013, .0085), ((.045, -.014), (.176, -.034), .0085, .0075), ((.022, -.040), (.052, -.150), .0095, .0085)], pod=(.098, -.008, .026, .017), key=(.046, -.086)),
    # the meters: the window's half size; middle and radius of each dial; the display's middle and width
    meters_by=(0, 0, -.026), window=(.166, .062), dial_rpm=(0, 0, .0575), dial_speed=(-.110, -.010, .0440), display=(.110, -.004, .092), brow=(.196, .096),
    scale=dict(rpm=(9, 1, 5, 8.5), speed=(360, 30, 3, None)), dial_from=225, dial_sweep=270,
    # the dash's section (x, z), where it is, the hollow under its upper wing, vents (y, z, half width, half height, lean)
    dash=[(1.06, .748, 1), (.92, .780), (.72, .796), (.600, .788), (.552, .752), (.545, .700), (.575, .640), (.640, .560), (.72, .500, 1), (1.06, .50, 1)], dash_x=(.36, 1.04), dash_z=(.44, .90), hollow=dict(z=.672, rise=.02, h=.022, x=.640),
    vents=[(.595, .742, .055, .017, .3), (-.245, .742, .070, .017, -.3), (-.575, .742, .070, .017, -.3)], screen_at=(.455, 0, .610), screen_ax=(-.80, 0, .60), screen=(.140, .1925),
    console_top=[(-.60, .385), (-.30, .385), (-.23, .365), (-.15, .275), (.02, .285), (.20, .318), (.33, .400), (.44, .500), (.60, .600)], console_wide=[(-.60, .092), (0, .090), (.30, .086), (.60, .110)], arm_to=-.205, keys=(.150, .195, .240), keys_y=-.028, start_x=.290, guard=True, cup_x=-.085, cup_y=-.045,
    # the doors: from x to x, the colour's sweep, the armrest (z at x = 0, its rise, from, to), the line of the lower part, handles
    door_x=(-.470, .800), door_top=.014, sweep=[(-.47, .700), (-.20, .690), (.10, .660), (.35, .600), (.55, .560), (.80, .600)], arm=(.520, .10, -.330, .420), low_z=.395, pull=(.10, .615, .30, .600), latch=(.40, .690), switch_x=.265, speaker=(.60, .330),
    # the wall behind the seats, the shelf under the back window, the floor's rise to the toes, the front wheel's tub
    wall_x=-.640, wall_lean=.10, shelf_z=lambda x: .800 + .10 * np.clip((-.66 - x) / .26, 0, 1), shelf_to=-.915, toe=(.70, .93, .46), tub_x=.905, mat=(.24, .32), pillar=(.92, .18), pillar_w=.056,
    head_z=.98, visor=(.015, .155), dome=-.02, mirror=(.395, 0, .966), apron=.60, belt_path=[(-.52, .600, .985), (-.53, .660, .84), (-.53, .715, .60), (-.52, .725, .22)])


def build(book):
    import cabin, looks; M = book.material; M('Sabre_Accent', col='#b2480a', rough=.55, normal='grain', tile=.03, bump=.3); M('Sabre_Stitch', col='#e0671a', rough=.7); M('Sabre_Leather', col='#1f1f22', rough=.50, normal='grain', tile=.045, bump=.45); M('Sabre_Suede', col='#34353a', rough=.96, normal='fuzz', tile=.05, bump=.8); M('Sabre_Headliner', col='#2c2d31', rough=.97, normal='fuzz', tile=.05, bump=.7)
    for k in ('rpm', 'speed'): book.images['dial_' + k] = looks.jpg(cabin.dial(k, C), 92)
    cabin.build(book, C)
