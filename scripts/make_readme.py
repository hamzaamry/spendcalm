"""Draws the pictures of README.md into assets/readme/. Needs `npm install`, fonttools and brotli.

GitHub shows an SVG as a plain picture: its animations play, but it can't load anything, so the font and
the screenshot are inside each file. Everything is drawn on a page 1200 wide. The example is real:
1,000 on the card, 45 for internet and 100 for groceries, 28 days to payday."""
import base64
import io
from html import escape
from math import pi
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets' / 'readme'
FONTS = ROOT / 'node_modules' / '@expo-google-fonts' / 'hanken-grotesk'
# the colours of src/ui/theme.ts: ac, or, ink, bg, onAc, s2, ring, mu
ORANGE, LIGHT, INK, DARK, ON, S2, S3, MUTE = (
    '#ff8a4c', '#ffb27f', '#f5f3ef', '#131216', '#1d1006', '#29282e', '#46434d', '#a5a2ab'
)
DEEP, TRACK, SEAM, CROSS, FINE = '#f27a3a', '#e79461', '#ffd2b3', '#e0602a', '#6b6871'


def font(weight, name, text):
    f = TTFont(next((FONTS / name).glob('*.ttf')))
    s = subset.Subsetter()
    s.populate(text=text)
    s.subset(f)
    f.flavor = 'woff2'
    data = io.BytesIO()
    f.save(data)
    b = base64.b64encode(data.getvalue()).decode()
    return f'@font-face{{font-family:H;font-weight:{weight};src:url(data:font/woff2;base64,{b})format("woff2")}}'


used = {}  # weight -> letters of the picture being drawn
WEIGHTS = {500: ('500Medium', -0.01), 700: ('700Bold', -0.025), 900: ('900Black', -0.05)}


def text(x, y, size, t, fill=INK, w=700, anchor='start'):
    used.setdefault(w, set()).update(t)
    return f'<text x="{x}" y="{y}" font-size="{size}" fill="{fill}" class="w{w}" text-anchor="{anchor}">{escape(t)}</text>'


def save(name, w, h, label, body, css=''):
    faces = ''.join(font(k, WEIGHTS[k][0], ''.join(sorted(v))) for k, v in sorted(used.items()))
    faces += ''.join(f'.w{k}{{font-weight:{k};letter-spacing:{WEIGHTS[k][1]}em}}' for k in sorted(used))
    used.clear()
    (OUT / f'{name}.svg').write_text(
        # stretched to the last pixel, so no line shows between two pictures
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" preserveAspectRatio="none" role="img">'
        f'<title>{escape(label)}</title><style>{faces}text{{font-family:H,system-ui,sans-serif}}{css}'
        f'@media(prefers-reduced-motion:reduce){{*{{animation:none!important}}}}</style>{body}</svg>\n'
    )


def rect(c, x, y, w, h):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{c}"/>'


def seam(d, c=SEAM):
    return f'<path d="{d}" fill="none" stroke="{c}" stroke-width="5" stroke-dasharray="20 15" stroke-linecap="round"/>'


# ---------- the card of the logo, the same numbers as src/ui/Calm.tsx
BODY = f'<rect x="-31" y="-19.5" width="62" height="39" rx="7.5" fill="{INK}"/>'


def shut(x):
    return f'<path d="M{x - 6.1} -.5A6.1 6.1 0 0 0 {x + 6.1} -.5" fill="none" stroke="{DARK}" stroke-width="3.6" stroke-linecap="round"/>'


def awake(x):
    return f'<circle cx="{x}" r="6" fill="{DARK}"/><circle cx="{x - 1.6}" cy="-2" r="1.9" fill="#fff"/>'


L, R = -9.4, 9.4


# ---------- motion. Without it, everything is drawn as it ends.
def cut(name, secs, *on):
    """Shown only during the parts `on`, in % of a loop of `secs`."""
    frames, last = [], 0
    for a, b in on:
        if a > 0:
            frames += [(last, 0), (a - 0.01, 0)]
        frames += [(a, 1), (b if b == 100 else b - 0.01, 1)]
        last = b
    if last < 100:
        frames += [(last, 0), (100, 0)]
    steps = ''.join(f'{p:g}%{{opacity:{v}}}' for p, v in frames)
    return f'@keyframes {name}{{{steps}}}.{name}{{animation:{name} {secs}s linear infinite}}'


def group(name, body, hidden=False):
    return f'<g class="{name}"{" opacity=" + chr(34) + "0" + chr(34) if hidden else ""}>{body}</g>'


# ---------- 1. asleep, under the headline
def bed():
    pillow = (
        f'<rect x="150" y="142" width="900" height="470" rx="120" fill="{S2}"/>'
        f'<path d="M214 260q-30 90 0 200M986 260q30 90 0 200" fill="none" stroke="{S3}" stroke-width="7" stroke-linecap="round"/>'
    )
    asleep = shut(L) + group('eye', shut(R)) + group('peek', awake(R), hidden=True)
    face = group('up', awake(L) + awake(R), hidden=True) + group('down', asleep)
    card = f'<g transform="translate(600 414) scale(10.4)"><g class="chest">{BODY}<g transform="translate(0 -4.5)">{face}</g></g></g>'
    blanket = rect(ORANGE, 0, 540, 1200, 1100) + f'<path d="M-20 508Q600 463 1220 508V618Q600 578 -20 618Z" fill="{LIGHT}"/>'
    for i, line in enumerate(('A budget app', 'made for exactly', 'one person.')):
        blanket += text(54, 768 + i * 140, 154, line, ON, 900)
    blanket += text(60, 1146, 50, 'It isn’t you. You can still have it, it’s free.', ON)
    save(
        'bed', 1200, 1220, 'A budget app made for exactly one person. It isn’t you. You can still have it, it’s free.',
        rect(DARK, 0, 0, 1200, 1220) + text(60, 92, 64, 'spendcalm') + text(1140, 88, 38, 'for Android', MUTE, 500, 'end')
        + pillow + card + group('pull', group('sheet', blanket)),
        # once: awake, the blanket comes up, asleep. Then it breathes, and opens one eye every 9 s
        '.up{animation:up 2.3s linear}@keyframes up{0%,74%{opacity:1}76%,100%{opacity:0}}'
        '.down{animation:down 2.3s linear}@keyframes down{0%,74%{opacity:0}76%,100%{opacity:1}}'
        '.pull{animation:pull 2.3s cubic-bezier(.3,.8,.3,1)}@keyframes pull{0%,38%{transform:translateY(330px)}100%{transform:none}}'
        '.chest{animation:chest 3.8s 2.3s ease-in-out infinite}@keyframes chest{50%{transform:translateY(-.7px)}}'
        '.sheet{animation:sheet 3.8s 2.3s ease-in-out infinite}@keyframes sheet{50%{transform:translateY(-8px)}}'
        + (cut('peek', 9, (40, 55)) + cut('eye', 9, (0, 40), (55, 100))).replace('9s linear', '9s 3s linear'),
    )


# ---------- 2. where the number comes from
def total():
    secs, at = 11, [0, 8, 16, 25, 100]
    body, css = rect(INK, 0, 0, 1200, 520), ''
    for i, n in enumerate(('1,000', '955', '855')):
        body += group(f'n{i}', text(60, 300, 200, n, DARK, 900), hidden=True)
        css += cut(f'n{i}', secs, (at[i], at[i + 1]))
    body += group('n3', text(60, 300, 330, '30', DARK, 900) + text(440, 244, 56, 'TND', DARK) + text(440, 300, 56, 'today', DARK))
    css += cut('n3', secs, (at[3], 100))
    for i, (n, what) in enumerate((('1,000', 'on the card'), ('− 45', 'internet'), ('− 100', 'groceries'), ('÷ 28', 'days to payday'))):
        y = 108 + i * 66
        body += group(f'l{i}', text(850, y, 42, n, DARK, 700, 'end') + text(872, y, 38, what, DARK, 500))
        css += cut(f'l{i}', secs, (at[i], 100)) if i else ''
    body += text(60, 394, 44, 'What you can spend today', DARK) + text(60, 450, 44, 'and still be fine until payday.', DARK)
    save('sum', 1200, 520, '30 TND today: 1,000 on the card, minus 45 for internet and 100 for groceries, over 28 days.',
         body + seam('M22 22H1178V498H22Z', LIGHT), css)


# ---------- 3. three patches: Home in a pocket, a bill that sleeps, a price to try
def patches():
    home = base64.b64encode((OUT / 'home.webp').read_bytes()).decode()
    pocket = (
        rect(DEEP, 0, 0, 600, 820)
        + '<clipPath id="in"><path d="M0 0H600V740H0Z"/></clipPath><clipPath id="glass"><rect x="108" y="50" width="384" height="800" rx="32"/></clipPath>'
        + '<g clip-path="url(#in)"><g class="phone"><rect x="96" y="36" width="408" height="830" rx="44" fill="#050506"/>'
        + f'<image x="108" y="50" width="384" height="676" preserveAspectRatio="xMidYMin meet" clip-path="url(#glass)" href="data:image/webp;base64,{home}"/></g></g>'
        + f'<path d="M50 560H550V740a36 36 0 0 1-36 36H86a36 36 0 0 1-36-36Z" fill="{ORANGE}"/>'
        + seam('M68 590V736a22 22 0 0 0 22 22H510a22 22 0 0 0 22-22V590')
        + f'<path d="M42 560H558" stroke="{LIGHT}" stroke-width="26" stroke-linecap="round"/>'
        + text(300, 690, 46, 'One number on Home', ON, 700, 'middle')
    )

    # asleep until 5 Feb, up to pay, then asleep until 5 Mar. One blanket for each date.
    eyes = group('zz', f'<g transform="translate(0 -5)">{shut(L)}{shut(R)}</g>') + group('paying', awake(L) + awake(R), hidden=True)
    blanket = (
        f'<path d="M-34 5.6H34V16.6a6 6 0 0 1-6 6H-28a6 6 0 0 1-6-6Z" fill="{ORANGE}"/>'
        f'<rect x="-35" y="3.6" width="70" height="4.6" rx="2.3" fill="{LIGHT}"/>'
        + group('feb', text(0, 18.4, 9, '5 Feb', ON, 700, 'middle')) + group('mar', text(0, 18.4, 9, '5 Mar', ON, 700, 'middle'), hidden=True)
    )
    bill = (
        rect(DARK, 600, 0, 600, 410)
        + f'<g transform="translate(766 128) scale(3.5)">{group("hop", BODY + eyes)}{group("tuck", blanket)}</g>'
        + text(916, 112, 44, 'Gym')
        + group('zz', text(916, 166, 40, 'asleep', MUTE, 500)) + group('paying', text(916, 166, 40, '− 80 today', LIGHT, 500), hidden=True)
        + text(650, 290, 50, 'Bills sleep until') + text(650, 350, 50, 'the day they leave.')
        + seam('M622 22H1178V388H622Z', S3)
    )

    # 300 of the 855 that are free. 555 over the 27 days after today is 20 a day: src/engine/whatif.ts
    x, y, r, share = 758, 548, 80, 300 / 855
    around, deg = 2 * pi * r, f'{360 * share:.1f}'
    arc = f'{around * share:.1f} {around:.1f}'
    ring = (
        rect(LIGHT, 600, 410, 600, 410)
        + f'<circle cx="{x}" cy="{y}" r="{r}" fill="none" stroke="{TRACK}" stroke-width="20"/>'
        + f'<circle class="arc" cx="{x}" cy="{y}" r="{r}" fill="none" stroke="{ON}" stroke-width="20" stroke-linecap="round" stroke-dasharray="{arc}" transform="rotate(-90 {x} {y})"/>'
        + f'<g transform="translate({x} {y})"><g class="knob" transform="rotate({deg})"><circle cy="-{r}" r="19" fill="{INK}"/></g></g>'
        + ''.join(group(f'p{i}', text(x, y + 16, 46, str(i * 100), ON, 700, 'middle'), hidden=i < 3) for i in range(4))
        + text(872, 532, 48, 'What if I', ON) + text(872, 588, 48, 'buy it?', ON)
        + group('ask', text(650, 716, 50, 'Turn the ring to', ON) + text(650, 774, 50, 'the price.', ON), hidden=True)
        + group('p3', text(650, 716, 50, 'You’d feel it. 20 a day', ON) + text(650, 774, 50, 'until payday.', ON))
        + seam('M622 432H1178V798H622Z', ORANGE)
    )
    save(
        'patches', 1200, 820,
        'The Home screen, showing 30 TND safe to spend today. A gym bill that sleeps until 5 February. What if I buy it at 300? You’d feel it: 20 a day until payday.',
        pocket + bill + ring,
        '.phone{animation:phone 14s cubic-bezier(.3,.9,.3,1) infinite}@keyframes phone{0%,100%{transform:translateY(520px)}8%,95%{transform:none}}'
        '.tuck{animation:tuck 12s ease-in-out infinite}@keyframes tuck{0%,30%,69%,100%{transform:none;opacity:1}35%,64%{transform:translateY(16px);opacity:0}}'
        '.hop{animation:hop 12s ease-in-out infinite}@keyframes hop{0%,33%,39%,50%,57%,100%{transform:none}36%{transform:translateY(-4px)}53%{transform:translateX(5px) rotate(5deg)}}'
        + cut('zz', 12, (0, 32), (66, 100)) + cut('paying', 12, (32, 66)) + cut('feb', 12, (0, 45)) + cut('mar', 12, (45, 100))
        + f'.arc{{animation:arc 10s linear infinite}}@keyframes arc{{0%,12%,100%{{stroke-dasharray:.1 {around:.1f}}}36%,95%{{stroke-dasharray:{arc}}}}}'
        f'.knob{{animation:knob 10s linear infinite}}@keyframes knob{{0%,12%,100%{{transform:rotate(0deg)}}36%,95%{{transform:rotate({deg}deg)}}}}'
        + cut('p0', 10, (0, 20), (98, 100)) + cut('p1', 10, (20, 28)) + cut('p2', 10, (28, 36)) + cut('p3', 10, (36, 98))
        + cut('ask', 10, (0, 36), (98, 100)),
    )


# ---------- 4. the end of the blanket: 66% of the page, and 34% that is a link
WASH, LINK = 792, 408


def label():
    def icon(x, d):
        cross = f'<path d="M-34 -34L34 34M34 -34L-34 34" stroke="{CROSS}"/>'
        return f'<g transform="translate({x} 120) scale(1.2)" fill="none" stroke="{DARK}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round">{d}{cross}</g>'

    save(
        'label', WASH, 474, '100% kept on this phone. No server, no account, no tracking, no bank sync. Dinars only. Backups only if you ask for one.',
        f'<path d="M0 0H{WASH}V474H50a50 50 0 0 1-50-50Z" fill="{ORANGE}"/>'
        + seam(f'M22 0V420a30 30 0 0 0 30 30H{WASH - 10}') + rect(INK, 60, 0, 690, 416) + seam('M80 20H732', S3)
        + icon(144, '<path d="M-30 18a17 17 0 0 1 4-34a24 24 0 0 1 46 4a15 15 0 0 1 8 30Z"/>')
        + icon(284, '<circle cy="-12" r="14"/><path d="M-28 30a28 24 0 0 1 56 0Z"/>')
        + icon(424, '<path d="M-34 0Q0 -40 34 0Q0 40 -34 0Z"/><circle r="9"/>')
        + icon(564, '<path d="M-32 -8L0 -28L32 -8ZM-22 -4V24M0 -4V24M22 -4V24M-32 28H32"/>')
        + text(100, 236, 42, '100% kept on this phone.', DARK)
        + text(100, 292, 36, 'No server, no account, no tracking,', DARK, 500) + text(100, 338, 36, 'no bank sync. Dinars only.', DARK, 500)
        + text(100, 388, 30, 'Backups only if you ask for one.', FINE, 500),
    )


def download():
    save(
        'download', LINK, 474, 'Download the APK',
        f'<path d="M0 0H{LINK}V424a50 50 0 0 1-50 50H0Z" fill="{ORANGE}"/>'
        + seam(f'M18 450H{LINK - 52}a30 30 0 0 0 30-30V0')
        + text(186, 180, 54, 'Download', ON, 700, 'middle') + text(186, 244, 54, 'the APK →', ON, 700, 'middle')
        + seam('M20 82H352V304H20Z', ON),
    )


for draw in (bed, total, patches, label, download):
    draw()
