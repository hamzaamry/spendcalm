"""Draws the logo (a bank card, asleep, on an orange circle) into assets/. Needs Pillow."""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / 'assets'
S = 4096  # drawn large, scaled down for smooth edges
ORANGE, INK, DARK = '#ff8a4c', '#f5f3ef', '#131216'
# the logo is drawn on a circle 84 wide, the same numbers as src/ui/Calm.tsx
CIRCLE, W, H, R = 84, 62, 39, 7.5


def mark(k, card=INK, eye=DARK, circle=None):
    """The card in the middle of a transparent square; `k`: how much of the square one unit takes."""
    im = Image.new('RGBA', (S, S))
    d = ImageDraw.Draw(im)
    u = S * k
    at = lambda *xy: [S / 2 + v * u for v in xy]
    if circle:
        r = CIRCLE / 2
        d.ellipse(at(-r, -r, r, r), fill=circle)
    d.rounded_rectangle(at(-W / 2, -H / 2, W / 2, H / 2), R * u, fill=card)
    for x in (-9.4, 9.4):
        d.arc(at(x - 7.9, -8.4, x + 7.9, 7.4), 0, 180, fill=eye, width=round(3.6 * u))
        for end in (x - 6.1, x + 6.1):
            d.ellipse(at(end - 1.8, -2.3, end + 1.8, 1.3), fill=eye)
    return im


def save(im, name, size=1024):
    im.resize((size, size), Image.LANCZOS).save(OUT / name)


plain = Image.new('RGBA', (S, S), ORANGE)
clear = (0, 0, 0, 0)  # the eyes are holes where Android paints the shape itself
save(Image.alpha_composite(plain, mark(1 / 92)).convert('RGB'), 'icon.png')
# Android shows the middle 72 of 108
save(mark(1 / 92 * 72 / 108), 'android-icon-foreground.png')
save(mark(1 / 92 * 72 / 108, 'white', clear), 'android-icon-monochrome.png')
save(mark(1 / 66, 'white', clear), 'notification-icon.png', 96)
save(mark(1 / CIRCLE, circle=ORANGE), 'splash.png')
