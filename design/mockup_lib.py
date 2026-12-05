# -*- coding: utf-8 -*-
"""Render the Nudge selection-menu design mockup to PNG (no browser needed)."""
import re, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter

S = 2  # supersample factor
def s(v): return int(round(v * S))

# ---------- palette ----------
INK      = (31, 31, 31)
MUTED    = (95, 99, 104)
FAINT    = (128, 134, 139)
LINE     = (230, 232, 235)
HAIR     = (240, 241, 243)
BG       = (244, 245, 246)
WHITE    = (255, 255, 255)
SEL      = (209, 226, 250)
GREEN    = (52, 168, 83)
GREEN_BG = (232, 245, 234)
DARK_BG  = (23, 24, 26)
DARK_SURF= (38, 40, 43)
DARK_LN  = (58, 61, 65)
DARK_TX  = (201, 205, 210)

FONT_DIR = "C:/Windows/Fonts/"
_fcache = {}
def F(kind, size, text="") -> ImageFont.FreeTypeFont:
    cjk = bool(re.search(r'[\u3000-\u303f\u4e00-\u9fff\uff00-\uffef]', text))
    key = (kind, size, cjk)
    if key in _fcache: return _fcache[key]
    name = {
        ("ui", False): "segoeui.ttf", ("ui", True): "msyh.ttc",
        ("sb", False): "seguisb.ttf", ("sb", True): "msyhbd.ttc",
        ("b", False): "segoeuib.ttf",  ("b", True): "msyhbd.ttc",
        ("serif", False): "georgia.ttf", ("serif", True): "msyh.ttc",
        ("serifb", False): "georgiab.ttf", ("serifb", True): "msyhbd.ttc",
    }[(kind, cjk)]
    f = ImageFont.truetype(FONT_DIR + name, s(size))
    _fcache[key] = f
    return f

CJK_CHARS = r'\u3000-\u303f\u4e00-\u9fff\uff00-\uffef'
TOK_RE = re.compile(r'[' + CJK_CHARS + r']|[^\s' + CJK_CHARS + r']+')

def is_cjk(ch): return bool(re.match(r'[' + CJK_CHARS + r']', ch))

class P:
    def __init__(self, size=None, bg=BG):
        self.size = size
        self.img = Image.new("RGB", (s(size[0]), s(size[1])), bg) if size else None
        self.d = ImageDraw.Draw(self.img) if size else None
    def on(self): return self.d is not None

    def rrect(self, x, y, w, h, r, fill=None, outline=None, width=1):
        if not self.on(): return
        self.d.rounded_rectangle([s(x), s(y), s(x + w), s(y + h)], radius=s(r),
                                 fill=fill, outline=outline, width=max(1, s(width)))
    def rect(self, x, y, w, h, fill):
        if not self.on(): return
        self.d.rectangle([s(x), s(y), s(x + w), s(y + h)], fill=fill)
    def circle(self, cx, cy, r, fill=None, outline=None, width=1):
        if not self.on(): return
        self.d.ellipse([s(cx - r), s(cy - r), s(cx + r), s(cy + r)], fill=fill,
                       outline=outline, width=max(1, s(width)))
    def line(self, pts, fill, w=1):
        if not self.on(): return
        self.d.line([(s(x), s(y)) for x, y in pts], fill=fill, width=max(1, round(w * S)), joint="curve")
        for x, y in (pts[0], pts[-1]):
            self.circle(x, y, w / 2, fill=fill)
    def poly(self, pts, fill):
        if not self.on(): return
        self.d.polygon([(s(x), s(y)) for x, y in pts], fill=fill)
    def text(self, x, y, txt, font, fill, anchor="la"):
        if not self.on(): return
        self.d.text((s(x), s(y)), txt, font=font, fill=fill, anchor=anchor)
    def tracked(self, x, y, txt, font, fill, tracking=1.2):
        if not self.on(): return
        cx = x
        for ch in txt:
            self.d.text((s(cx), s(y)), ch, font=font, fill=fill, anchor="la")
            cx += font.getlength(ch) / S + tracking
    def shadow(self, x, y, w, h, r, alpha=34, blur=9, dy=4):
        if not self.on(): return
        layer = Image.new("RGBA", self.img.size, (0, 0, 0, 0))
        dd = ImageDraw.Draw(layer)
        dd.rounded_rectangle([s(x), s(y + dy), s(x + w), s(y + h + dy)], radius=s(r), fill=(0, 0, 0, alpha))
        layer = layer.filter(ImageFilter.GaussianBlur(s(blur)))
        self.img = Image.alpha_composite(self.img.convert("RGBA"), layer).convert("RGB")
        self.d = ImageDraw.Draw(self.img)
    def push_down(self, y):  # ensure canvas is tall enough when drawing
        pass

# ---------- text layout ----------
def space_w(font): return font.getlength(" ") / S

def layout_tokens(text, font, maxw):
    """Return lines: [[(tok, x, w), ...], ...] with x/w in css px."""
    toks = TOK_RE.findall(text)
    closing = "，。；：、！？…）】》”’·"
    merged = []
    for tok in toks:
        if merged and tok[0] in closing:
            merged[-1] = merged[-1] + tok
        else:
            merged.append(tok)
    lines, cur, x = [], [], 0.0
    sp = space_w(font)
    for tok in merged:
        w = font.getlength(tok) / S
        if not cur:
            cur = [(tok, 0.0, w)]; x = w
            continue
        gap = 0 if is_cjk(tok[0]) else sp
        if x + gap + w <= maxw:
            cur.append((tok, x + gap, w)); x += gap + w
        else:
            lines.append(cur); cur = [(tok, 0.0, w)]; x = w
    if cur: lines.append(cur)
    return lines

def line_width(line): 
    return line[-1][1] + line[-1][2] if line else 0.0

def draw_lines(p, x, y, lines, font, fill, line_h, emph=None):
    for ln in lines:
        for tok, tx, w in ln:
            p.text(x + tx, y, tok, font, fill)
            if emph and tok and all(ch in emph for ch in tok):
                if p.on():
                    p.d.line([(s(x + tx), s(y + line_h * 0.92)), (s(x + tx + w), s(y + line_h * 0.92))],
                             fill=(218, 220, 224), width=s(1))
        y += line_h
    return y

def block(text, font, maxw, line_h):
    lines = layout_tokens(text, font, maxw)
    return lines, len(lines) * line_h

# ---------- icons (Lucide geometry, 24x24 grid) ----------
def icon_languages(p, cx, cy, sz, color, sw=1.8):
    k = sz / 24.0
    def T(x, y): return (cx + (x - 12) * k, cy + (y - 12) * k)
    p.line([T(5, 8), T(11, 14)], color, sw)
    p.line([T(4, 14), T(10, 8), T(12, 5)], color, sw)
    p.line([T(2, 5), T(14, 5)], color, sw)
    p.line([T(7, 2), T(8, 2)], color, sw)
    p.line([T(22, 22), T(17, 12), T(12, 22)], color, sw)
    p.line([T(14, 18), T(20, 18)], color, sw)

def icon_wand(p, cx, cy, sz, color, sw=1.8):
    k = sz / 24.0
    def T(x, y): return (cx + (x - 12) * k, cy + (y - 12) * k)
    p.line([T(21.6, 3.6), T(20.4, 2.4)], color, sw)
    p.line([T(19.4, 2.4), T(2.4, 18.6)], color, sw)
    p.line([T(2.4, 20.4), T(3.6, 21.6)], color, sw)
    p.line([T(14, 7), T(17, 10)], color, sw)
    p.line([T(5, 6), T(5, 10)], color, sw)
    p.line([T(19, 14), T(19, 18)], color, sw)
    p.line([T(10, 2), T(10, 4)], color, sw)
    p.line([T(7, 8), T(3, 8)], color, sw)
    p.line([T(21, 16), T(17, 16)], color, sw)
    p.line([T(11, 3), T(9, 3)], color, sw)

def icon_ellipsis(p, cx, cy, sz, color, sw=1.8):
    k = sz / 24.0
    for x in (5, 12, 19):
        p.circle(cx + (x - 12) * k, cy, max(0.9, 1.0 * k * 2.4), fill=color)

def icon_arrow_up(p, cx, cy, sz, color, sw=2.0):
    k = sz / 24.0
    def T(x, y): return (cx + (x - 12) * k, cy + (y - 12) * k)
    p.line([T(12, 19), T(12, 5)], color, sw)
    p.line([T(5, 12), T(12, 5), T(19, 12)], color, sw)

def icon_brand(p, cx, cy, sz, color):
    k = sz / 32.0
    # bar
    p.rrect(cx + (2 - 16) * k, cy + (14 - 16) * k, 20 * k, 6 * k, 3 * k, fill=color)
    # echo at 18%
    if p.on():
        lay = Image.new("RGBA", p.img.size, (0, 0, 0, 0))
        dd = ImageDraw.Draw(lay)
        dd.rounded_rectangle([s(cx + (8 - 16) * k), s(cy + (24 - 16) * k),
                              s(cx + (28 - 16) * k), s(cy + (30 - 16) * k)],
                             radius=s(3 * k), fill=color + (46,))
        p.img = Image.alpha_composite(p.img.convert("RGBA"), lay).convert("RGB")
        p.d = ImageDraw.Draw(p.img)
    p.circle(cx + (26 - 16) * k, cy + (8 - 16) * k, 4 * k, fill=color)

# ---------- composite parts ----------
def toolbar(p, x, y, hover=None, active=None, dark=False, scale=1.0, shadow=True):
    b = 30 * scale; pad = 3 * scale; gap = 2 * scale; sep_m = 3 * scale
    w = pad + b + gap + b + gap + sep_m + 1 + sep_m + b + pad
    h = b + pad * 2
    if shadow:
        p.shadow(x, y, w, h, 10 * scale, alpha=(60 if dark else 34), blur=7 * scale, dy=3 * scale)
    p.rrect(x, y, w, h, 10 * scale,
            fill=(DARK_SURF if dark else WHITE),
            outline=(DARK_LN if dark else LINE), width=1)
    cx = x + pad
    col = (DARK_TX if dark else (60, 64, 67))
    hi = (255, 255, 255) if dark else (17, 17, 17)
    hovbg = (51, 54, 58) if dark else HAIR
    for i, fn in enumerate((icon_languages, icon_wand)):
        bx = cx + i * (b + gap)
        if (hover == i) or (active == i):
            p.rrect(bx, y + pad, b, b, 7 * scale, fill=hovbg)
        fn(p, bx + b / 2, y + pad + b / 2, 18 * scale, hi if (hover == i or active == i) else col)
    sx = cx + 2 * (b + gap) + sep_m
    p.rect(sx, y + (h - 16 * scale) / 2, 1, 16 * scale, (DARK_LN if dark else (232, 234, 237)))
    bx = sx + 1 + sep_m
    if hover == 2:
        p.rrect(bx, y + pad, b, b, 7 * scale, fill=hovbg)
    icon_ellipsis(p, bx + b / 2, y + pad + b / 2, 18 * scale, hi if hover == 2 else col)
    return w, h

def card_translate(p, x, y, w=404, dark=False, alpha_bg=None):
    surf = DARK_SURF if dark else WHITE
    ln = DARK_LN if dark else LINE
    ink = (232, 234, 237) if dark else INK
    muted = (154, 160, 166) if dark else MUTED
    faint = (128, 134, 139) if dark else (154, 160, 166)
    pad = 16
    quote = "But the trouble with the attention economy is not that it gives us too little to look at; it is that it never lets us look at any one thing for long enough to understand it."
    trans = "但注意力经济的麻烦，不在于它让我们能看的东西太少；而在于它从不让我们在同一个东西上停留到足以理解它。"
    expl  = "这句在反驳上一段：问题不是意志力不够，也不是选择太少。它把矛头指向停留时间——信息给得又多又碎，理解需要的那三十秒被切走了。"

    fq = F("ui", 12.5, quote); ft = F("ui", 15, trans); fe = F("ui", 13.5, expl)
    fl = F("sb", 10.5, "译文")
    q_all = layout_tokens(quote, fq, w - 28 - 26)
    qlines = q_all[:2]
    if len(q_all) > 2 and qlines:
        tok, tx, tw = qlines[-1][-1]
        qlines[-1][-1] = (tok + "…", tx, tw + fq.getlength("…") / S)
    qh = len(qlines) * 18.75
    tlines, th = block(trans, ft, w - pad * 2, 25.8)
    elines, eh = block(expl, fe, w - pad * 2, 23.2)

    hd_h = 13 + max(20, qh) + 11
    bd_h = 14 + 14 + 4 + th + 14 + 14 + 4 + eh + 6
    ft_h = 12 + 34 + 12
    hint_h = 14 + 10
    H = hd_h + bd_h + hint_h + ft_h

    p.shadow(x, y, w, H, 14, alpha=(70 if dark else 30), blur=10, dy=5)
    p.rrect(x, y, w, H, 14, fill=surf, outline=ln, width=1)
    # header
    icon_brand(p, x + 14 + 10, y + 12 + 10, 20, (232, 234, 237) if dark else (60, 64, 67))
    qy = y + 13
    for ln_ in qlines:
        for tok, tx, tw in ln_:
            p.text(x + 14 + 26 + tx, qy, tok, fq, muted)
        qy += 18.75
    if p.on():
        p.d.line([(s(x), s(y + hd_h)), (s(x + w), s(y + hd_h))], fill=(DARK_LN if dark else HAIR), width=s(1))
    # body
    by = y + hd_h + 14
    p.text(x + pad, by, "译文", fl, faint); by += 14 + 4
    by = draw_lines(p, x + pad, by, tlines, ft, ink, 25.8)
    by += 14
    p.text(x + pad, by, "解释", fl, faint); by += 14 + 4
    by = draw_lines(p, x + pad, by, elines, fe, muted, 23.2, emph="停留时间")
    by += 6
    p.text(x + pad, by, "结合本页上下文，不是逐字直译", F("ui", 10.5, "结合"), faint)
    by += hint_h
    if p.on():
        p.d.line([(s(x), s(by - 6)), (s(x + w), s(by - 6))], fill=(DARK_LN if dark else HAIR), width=s(1))
    p.rrect(x + 12, by + 6, w - 24 - 36, 34, 8, fill=(31, 32, 35) if dark else (247, 248, 249))
    p.text(x + 12 + 11, by + 6 + 9, "继续追问，比如「举个反例」", F("ui", 12.5, "继续"), (154, 160, 166) if dark else (154, 160, 166))
    p.circle(x + w - 12 - 14, by + 6 + 17, 14, fill=(232, 234, 237) if dark else (31, 31, 31))
    icon_arrow_up(p, x + w - 12 - 14, by + 6 + 17, 15, (23, 24, 26) if dark else WHITE, 2.2)
    return H
