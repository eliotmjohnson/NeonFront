# surf.py SCANS PROPS OUT: turns scanned surfaces into detail maps that work under any paint colour.
#   s_<k>_d: red = brightness against the surface's own average (sqrt, /3), green = rust, blue = roughness against average (/2)
#   s_<k>_n: red/green = normal, blue = cavity shade
import sys, numpy as np
from PIL import Image
scans, props, out = sys.argv[1:4]
I = lambda p, m='RGB': np.asarray(Image.open(p).convert(m)).astype(np.float32) / 255
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.clip(c, 1e-9, None) ** (1 / 2.4) - .055)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def save(a, name, q, half=False):
    p = f'{out}/{name}.webp'; im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)); im = im.resize((im.width // 2, im.height // 2), Image.LANCZOS) if half else im   # the steel is smooth enough for half size
    im.save(p, quality=q, method=6); import os; print(name, a.shape[:2], os.path.getsize(p) // 1024, 'KB')
for k, n in (('steel', 'green_metal_rust'), ('floor', 'hangar_concrete_floor')):
    c = lin(I(f'{scans}/{n}__Diffuse.jpg')); L = c @ [.2126, .7152, .0722]; ro = I(f'{scans}/{n}__Rough.jpg', 'L'); nm = I(f'{scans}/{n}__nor_gl.jpg'); ao = I(f'{scans}/{n}__AO.jpg', 'L')
    rust = ss(.02, .16, (c[..., 0] - c[..., 1]) / (c.sum(-1) + .01)) if k == 'steel' else np.zeros_like(L)
    print(k, 'mean', L.mean().round(4), 'std/mean', (L.std() / L.mean()).round(3), 'rust', rust.mean().round(4), 'rough', ro.mean().round(3), ro.std().round(3), 'normal std', nm[..., :2].std().round(4))
    save(np.stack([np.sqrt(L / np.median(L) / 3), rust, ro / ro.mean() / 2], -1), f's_{k}_d', 86, k == 'steel')
    save(np.stack([nm[..., 0] - nm[..., 0].mean() + .5, nm[..., 1] - nm[..., 1].mean() + .5, ao], -1), f's_{k}_n', 86, k == 'steel')
# the military case: olive and orange-brown to the game's cold dark paint; lettering, wear and dirt stay
P = f'{props}/old_military_crate/textures/old_military_crate_'
c = lin(I(P + 'diff_1k.jpg')); L = (c @ [.3, .6, .1])[..., None]; warm = ss(.05, .3, (c[..., :1] - c[..., 2:]) / (c.sum(-1, keepdims=True) + .01)) * ss(.05, .16, L)
cold = L * np.array([.80, .92, 1.38]); col = cold * (1 - warm * .35) + c * warm * .35
save(srgb(col), 'p_case_c', 84); save(I(P + 'nor_gl_1k.jpg'), 'p_case_n', 84); save(I(P + 'arm_1k.jpg'), 'p_case_o', 80)
P = f'{props}/power_box_01/textures/power_box_01_'
c = lin(I(P + 'diff_1k.jpg')); L = (c @ [.3, .6, .1])[..., None]; sat = c.max(-1, keepdims=True) - c.min(-1, keepdims=True); keep = ss(.12, .35, sat); col = L * np.array([.62, .70, 1.0]) * .8 * (1 - keep) + c * .7 * keep
def half(a): return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).resize((512, 512), Image.LANCZOS)).astype(np.float32) / 255
save(half(srgb(col)), 'p_power_c', 84); save(half(I(P + 'nor_gl_1k.jpg')), 'p_power_n', 86); save(half(I(P + 'arm_1k.jpg')), 'p_power_o', 82)
P = f'{props}/concrete_road_barrier_02/textures/concrete_road_barrier_02_'
c = lin(I(P + 'diff_1k.jpg')); L = (c @ [.3, .6, .1])[..., None]; save(srgb(L * np.array([.62, .68, .92]) * .85), 'p_barrier_c', 82); save(I(P + 'nor_gl_1k.jpg'), 'p_barrier_n', 82); save(I(P + 'arm_1k.jpg'), 'p_barrier_o', 74)
