import sys, numpy as np
from PIL import Image
from scipy import ndimage as ndi
src, outdir = sys.argv[1], sys.argv[2]
im = np.asarray(Image.open(src).convert('RGB')).astype(np.float64)
NAMES = ['kei','compact','sedan','suv','minivan','wagon','coupe','open','other']
RB = [(0,700),(700,1350),(1350,2000)]; CB = [(0,680),(680,1320),(1320,2000)]
W, H, PAD = 256, 160, 10  # output canvas, padding
cells = [(r,c) for r in RB for c in CB]
crops = []
for (r0,r1),(c0,c1) in cells:
    a = im[r0:r1, c0:c1]
    darkness = (255 - a).max(axis=2)
    ink = darkness > 60
    lab, n = ndi.label(ink)
    sizes = ndi.sum(ink, lab, range(1, n+1))
    keep = np.isin(lab, [i+1 for i,s in enumerate(sizes) if s > 150])  # drop jpeg specks / ghost marks
    ys, xs = np.where(keep)
    y0, y1, x0, x1 = ys.min()-6, ys.max()+7, xs.min()-6, xs.max()+7
    a = a[y0:y1, x0:x1]; keep = keep[y0:y1, x0:x1]; darkness = darkness[y0:y1, x0:x1]
    # 外側の背景：明るい画素のうち、切り抜きの縁とつながっているもの
    light = (a.min(axis=2) > 236) & ~keep
    lab2, _ = ndi.label(light)
    border = set(np.unique(np.concatenate([lab2[0], lab2[-1], lab2[:,0], lab2[:,-1]]))) - {0}
    exterior = np.isin(lab2, list(border))
    alpha = np.where(exterior, 0.0, 1.0)
    # 縁の帯（外側背景に接する2px）：白との合成をほどいて、なめらかな透過に（白フリンジを除く）
    band = ndi.binary_dilation(exterior, iterations=2) & ~exterior
    soft = np.clip(darkness / 255.0 * 255 / max(1, 255 - 30), 0, 1)  # 濃さ→不透明度
    soft = np.clip((255 - a.min(axis=2)) / (255 - 30), 0, 1)
    alpha = np.where(band, np.maximum(soft, 0), alpha)
    # 色の補正：c = a*fg + (1-a)*255 → fg
    fg = a.copy()
    m = (alpha > 0) & (alpha < 1)
    for ch in range(3):
        f = fg[...,ch]; f[m] = np.clip((f[m] - (1-alpha[m])*255) / alpha[m], 0, 255)
    rgba = np.dstack([fg, alpha*255]).round().astype(np.uint8)
    crops.append(Image.fromarray(rgba, 'RGBA'))
# 大きさ揃え：共通の倍率（車体の長さ基準）で縮小し、最大幅・高さに収まらないものだけ個別に縮める。下端（タイヤ）をそろえる
maxw, maxh = W - 2*PAD, H - 2*PAD
scale = min(min(maxw / c.width for c in crops), 1)
for name, c in zip(NAMES, crops):
    s = scale
    if c.height * s > maxh: s = maxh / c.height
    r = c.resize((max(1,round(c.width*s)), max(1,round(c.height*s))), Image.LANCZOS)
    canvas = Image.new('RGBA', (W, H), (0,0,0,0))
    canvas.paste(r, ((W - r.width)//2, H - PAD - r.height), r)
    canvas.save(f'{outdir}/{name}.png', optimize=True)
    print(name, c.size, '->', r.size)
