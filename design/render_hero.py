# -*- coding: utf-8 -*-
"""Hero mockup: a page with a selection, the floating toolbar and the result card."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mockup_lib import *

ART_X, ART_W = 330, 620
PAGE_TOP = 138
BODY_Y = 300
BODY_F = ("serif", 16.5)
BODY_LH = 29.4

P1 = ("Every few months a new app promises to give you your attention back. It counts your "
      "minutes, blocks your feeds, and tells you, at the end of the week, how much of your life "
      "you spent looking at things you did not choose.")
P2 = ("The premise is flattering. It assumes the mind is a muscle that has simply gone slack, and "
      "that a firmer grip — a timer, a grayscale screen, a locked drawer — will restore it.")
P3 = ("But the trouble with the attention economy is not that it gives us too little to look at; "
      "it is that it never lets us look at any one thing for long enough to understand it.")
P4 = ("Reading is the clearest case. A paragraph asks for thirty seconds of stillness; a feed "
      "offers thirty seconds of motion. We do not lose the ability to read. We lose the habit of staying.")

def article_metrics():
    fb = F("serif", 16.5, P1)
    out = {}
    for name, txt in (("p1", P1), ("p2", P2), ("p3", P3)):
        lines = layout_tokens(txt, fb, ART_W)
        out[name] = lines
    y = BODY_Y
    pos = {}
    for name in ("p1", "p2", "p3"):
        pos[name] = y
        y += len(out[name]) * BODY_LH + 18
    return out, pos

def render():
    lines, pos = article_metrics()
    sel_bottom = pos["p3"] + len(lines["p3"]) * BODY_LH
    last = lines["p3"][-1]
    line_cx = ART_X + line_width(last) / 2
    tw, th = 38, 36
    tb_x = line_cx - tw / 2
    tb_y = sel_bottom + 8
    card_x = min(max(tb_x + tw / 2 - 202, 56), 40 + 1200 - 404 - 56)
    card_y = tb_y + th + 14

    probe = P()
    card_h = card_translate(probe, card_x, card_y, 404)
    page_h = (card_y + card_h + 34) - PAGE_TOP
    W = 1280
    H = PAGE_TOP + page_h + 36

    p = P((W, H))

    # sheet header
    p.text(40, 30, "Nudge 划词菜单 · 样子", F("sb", 20, "划词菜单"), INK)
    p.text(40, 62, "只读页面只有「翻译」；可编辑的输入框 / textarea / contenteditable 里才多一个「润色」。"
                   "纯图标配 tooltip，结果用贴着选区的浮动卡片，不跳侧边栏",
           F("ui", 12.5, "只读页面"), (107, 114, 128))

    # browser frame
    p.shadow(40, 100, 1200, 38 + page_h, 14, alpha=48, blur=18, dy=10)
    p.rrect(40, 100, 1200, 38 + page_h, 14, fill=(222, 225, 230))
    # chrome bits
    for i, c in enumerate(((198, 202, 209),) * 3):
        p.circle(56 + i * 14, 119, 4.5, fill=c)
    p.rrect(100, 104, 250, 32, 8, fill=WHITE)
    p.rrect(112, 113, 11, 11, 3, fill=INK)
    p.text(130, 112, "The Quiet Hour — Fieldnotes", F("ui", 11.5, "The Quiet Hour"), (60, 64, 67))
    p.rrect(370, 111, 840, 22, 7, fill=WHITE)
    p.text(384, 116, "fieldnotes.example/quiet-hour", F("ui", 11.5, "fieldnotes"), (95, 99, 104))
    # page (square top corners, rounded bottom)
    p.rrect(40, PAGE_TOP, 1200, page_h, 14, fill=WHITE)
    p.rect(40, PAGE_TOP, 1200, 14, WHITE)

    # article
    p.tracked(ART_X, 182, "THE LONG READ", F("sb", 11), (154, 160, 166), tracking=1.4)
    p.text(ART_X, 200, "The Quiet Hour", F("serifb", 34), (42, 44, 47))
    p.text(ART_X, 252, "On attention, and why the problem was never willpower.", F("ui", 15), (95, 99, 104))

    fb = F("serif", 16.5, P1)
    for name in ("p1", "p2", "p3"):
        y0 = pos[name]
        ls = lines[name]
        if name == "p3":
            for i, ln in enumerate(ls):
                p.rect(ART_X, y0 + i * BODY_LH + 2.5, line_width(ln), 26, SEL)
        for i, ln in enumerate(ls):
            for tok, tx, tw_ in ln:
                p.text(ART_X + tx, y0 + i * BODY_LH, tok, fb, (42, 44, 47))

    # toolbar (read-only article: translate only)
    toolbar(p, tb_x, tb_y, buttons=1)
    # card
    card_translate(p, card_x, card_y, 404)

    p.img.save(os.path.join(os.path.dirname(os.path.abspath(__file__)), "menu-mockup.png"))
    print("saved", W, H, "card_h", card_h)

render()
