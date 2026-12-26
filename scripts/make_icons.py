"""Draws the app icons (a sun setting over calm water) into assets/. Needs Pillow."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parent.parent / 'assets'
S = 2048  # drawn large, scaled down for smooth edges
C = S // 2
BG, GLOW = (14, 11, 31), (42, 34, 80)


def gradient(top, bottom, y0, y1):
    column = Image.new('RGB', (1, S))
    for y in range(S):
        t = min(1, max(0, (y - y0) / (y1 - y0)))
        column.putpixel((0, y), tuple(round(a + (b - a) * t) for a, b in zip(top, bottom)))
    return column.resize((S, S)).convert('RGBA')


def mark():
    """The logo alone on transparent, centred, inside Android's adaptive safe zone."""
    im = Image.new('RGBA', (S, S))

    def paint(fill, shape):
        mask = Image.new('L', (S, S))
        shape(ImageDraw.Draw(mask))
        im.paste(fill, (0, 0), mask)

    horizon, r = 1021, 420
    paint(gradient((255, 190, 130), (255, 128, 66), horizon - r, horizon),
          lambda d: d.pieslice([C - r, horizon - r, C + r, horizon + r], 180, 360, fill=255))

    def water(d):
        for y, w in ((1111, 1100), (1261, 760), (1411, 420)):
            d.rounded_rectangle([C - w // 2, y - 36, C + w // 2, y + 36], 36, fill=255)

    paint(gradient((150, 120, 255), (90, 70, 190), 1071, 1451), water)
    return im


def background():
    im = Image.new('RGBA', (S, S), BG)
    mask = Image.new('L', (S, S))
    ImageDraw.Draw(mask).ellipse([C - 700, C - 750, C + 700, C + 650], fill=255)
    im.paste(GLOW, (0, 0), mask.filter(ImageFilter.GaussianBlur(260)))
    return im


def white(im):
    out = Image.new('RGBA', im.size, (255, 255, 255, 0))
    out.putalpha(im.getchannel('A'))
    return out


def save(im, name, size=1024):
    im.resize((size, size), Image.LANCZOS).save(OUT / name)


logo, bg = mark(), background()
save(Image.alpha_composite(bg, logo).convert('RGB'), 'icon.png')
save(bg.convert('RGB'), 'android-icon-background.png')
save(logo, 'android-icon-foreground.png')
save(white(logo), 'android-icon-monochrome.png')
# status bar icons are tiny, so the mark fills the canvas instead of keeping the safe zone
small = white(logo).crop(logo.getbbox())
side = small.width + 80
canvas = Image.new('RGBA', (side, side), (255, 255, 255, 0))
canvas.paste(small, (40, (side - small.height) // 2))
save(canvas, 'notification-icon.png', 96)
