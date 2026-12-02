# 產生 PWA 圖示：深青綠底＋集資溫度計（珊瑚橘液柱）＋牛皮紙吊牌
import os
from PIL import Image, ImageDraw

MAIN, CREAM, CORAL, KRAFT, KRAFT_D, RED = '#0F4C5C', '#F3FBF8', '#E36414', '#F1DDB6', '#C9A46A', '#B33A2A'
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'icons')
os.makedirs(out, exist_ok=True)


def draw(size, pad):
    s = 4 * size
    im = Image.new('RGB', (s, s), MAIN)
    d = ImageDraw.Draw(im)
    x0 = pad * s
    w = s - 2 * x0
    # 溫度計
    tx, tw = x0 + w * .22, w * .2
    d.rounded_rectangle([tx, x0 + w * .02, tx + tw, x0 + w * .74], radius=tw / 2, fill=CREAM)
    d.ellipse([tx - tw * .35, x0 + w * .66, tx + tw * 1.35, x0 + w * .98], fill=CREAM)
    iw = tw * .48
    d.rounded_rectangle([tx + (tw - iw) / 2, x0 + w * .32, tx + (tw + iw) / 2, x0 + w * .8], radius=iw / 2, fill=CORAL)
    d.ellipse([tx - tw * .15, x0 + w * .71, tx + tw * 1.15, x0 + w * .93], fill=CORAL)
    for k in range(5):
        y = x0 + w * (.12 + k * .12)
        d.line([tx + tw + w * .02, y, tx + tw + w * .08, y], fill=CREAM, width=int(s * .012))
    # 吊牌
    gx, gy = x0 + w * .52, x0 + w * .3
    d.polygon([(gx, gy + w * .12), (gx + w * .12, gy), (gx + w * .46, gy), (gx + w * .46, gy + w * .5), (gx + w * .12, gy + w * .5), (gx, gy + w * .38)], fill=KRAFT, outline=KRAFT_D)
    hx, hy, hr = gx + w * .1, gy + w * .25, w * .035
    d.ellipse([hx - hr, hy - hr, hx + hr, hy + hr], fill=MAIN)
    d.arc([hx - w * .16, hy - w * .3, hx + w * .02, hy], 100, 260, fill=RED, width=int(s * .012))
    return im.resize((size, size), Image.LANCZOS)


draw(192, .1).save(os.path.join(out, 'icon-192.png'))
draw(512, .1).save(os.path.join(out, 'icon-512.png'))
draw(512, .2).save(os.path.join(out, 'icon-maskable-512.png'))
print('ok')
