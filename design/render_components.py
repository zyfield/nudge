# -*- coding: utf-8 -*-
"""Components sheet: hover tooltip, replace card, undo toast, dark theme."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mockup_lib import *

W, M = 1280, 40
TILE_W = 588

def tile(p, x, y, w, h, dark=False):
    p.shadow(x, y, w, h, 14, alpha=18, blur=8, dy=3)
    p.rrect(x, y, w, h, 14, fill=DARK_BG if dark else WHITE,
            outline=(43, 45, 48) if dark else LINE, width=1)

def caption(p, x, y, num, title, sub, dark=False):
    p.circle(x + 9, y + 9, 9, fill=(43, 45, 48) if dark else (232, 234, 237))
    p.text(x + 9, y + 9, str(num), F("sb", 10.5, "1"), (218, 220, 224) if dark else (60, 64, 67), anchor="mm")
    p.text(x + 26, y, title, F("sb", 13.5, title), (218, 220, 224) if dark else (60, 64, 67))
    tw = F("sb", 13.5, title).getlength(title) / S
    p.text(x + 30 + tw, y, sub, F("ui", 12, sub), (142, 146, 151) if dark else (128, 134, 139))

def tooltip(p, cx, bottom_y, text):
    f = F("ui", 11.5, text)
    tw = f.getlength(text) / S
    w, h = tw + 16, 24
    x = cx - w / 2
    y = bottom_y - h - 6
    p.shadow(x, y, w, h, 6, alpha=40, blur=6, dy=2)
    p.rrect(x, y, w, h, 6, fill=(32, 33, 36))
    p.poly([(cx - 4, y + h), (cx + 4, y + h), (cx, y + h + 4)], (32, 33, 36))
    p.text(cx, y + h / 2, text, f, (255, 255, 255), anchor="mm")
    return y

def chip(p, x, y, label, active=False, hover=False):
    f = F("ui", 12, label)
    w = f.getlength(label) / S + 24
    h = 26
    if active:
        p.rrect(x, y, w, h, 13, fill=(231, 235, 239), outline=(176, 182, 189), width=1)
    elif hover:
        p.rrect(x, y, w, h, 13, fill=(247, 248, 249), outline=LINE, width=1)
    else:
        p.rrect(x, y, w, h, 13, fill=WHITE, outline=LINE, width=1)
    p.text(x + w / 2, y + h / 2, label, f, INK if active else (95, 99, 104), anchor="mm")
    return w

def card_replace(p, x, y, w=404):
    orig = ("But the trouble with the attention economy is not that it gives us too little to look at; "
            "it is that it never lets us look at any one thing for long enough to understand it.")
    new = ("The difficulty with the attention economy is not a scarcity of material for observation, "
           "but rather that we are never granted sufficient time with any single object to comprehend it.")
    fo = F("ui", 12.5, orig)
    fn = F("ui", 14.5, new)
    pad = 16
    tone = "更正式"

    olines = layout_tokens(orig, fo, w - pad * 2)
    if len(olines) > 2:
        olines = olines[:2]
        tok, tx, tw = olines[-1][-1]
        olines[-1][-1] = (tok + "…", tx, tw + fo.getlength("…") / S)
    nlines = layout_tokens(new, fn, w - pad * 2 - 22)
    nh = len(nlines) * 24.6
    oh = len(olines) * 19.0

    hd_h = 13 + 20 + 11
    bd_h = 14 + 19 + oh + 14 + 19 + nh + 14 + 26 + 18 + 14
    bt_h = 34 + 14
    H = hd_h + bd_h + bt_h

    p.shadow(x, y, w, H, 14, alpha=30, blur=10, dy=5)
    p.rrect(x, y, w, H, 14, fill=WHITE, outline=LINE, width=1)
    icon_brand(p, x + 24, y + 23, 20, (60, 64, 67))
    p.text(x + 40, y + 14, "润色并替换", F("sb", 12.5, "润色并替换"), (60, 64, 67))
    sub = "按「%s」重写 · 结合上下文" % tone
    p.text(x + 46 + F("sb", 12.5, "润色并替换").getlength("润色并替换") / S, y + 14,
           sub, F("ui", 12, sub), (154, 160, 166))
    if p.on():
        p.d.line([(s(x), s(y + hd_h)), (s(x + w), s(y + hd_h))], fill=HAIR, width=s(1))

    by = y + hd_h + 14
    p.text(x + pad, by, "原文", F("sb", 10.5, "原文"), (154, 160, 166)); by += 19
    for i, ln in enumerate(olines):
        for tok, tx, tw in ln:
            p.text(x + pad + tx, by + i * 19.0, tok, fo, (154, 160, 166))
    by += oh + 14
    p.text(x + pad, by, "改写", F("sb", 10.5, "改写"), GREEN); by += 19
    p.rrect(x + pad - 4, by - 4, w - pad * 2 + 8, nh + 12, 8, fill=(240, 249, 241))
    p.rect(x + pad - 4, by - 4, 2.5, nh + 12, GREEN)
    draw_lines(p, x + pad + 7, by, nlines, fn, INK, 24.6)
    by += nh + 14

    # tone chips
    p.text(x + pad, by + 7, "语气", F("sb", 10.5, "语气"), (154, 160, 166))
    cx = x + pad + 32
    for i, label in enumerate(("更正式", "更口语", "更简洁", "更生动")):
        cw = chip(p, cx, by, label, active=(label == tone), hover=(label == "更口语"))
        cx += cw + 6
    by += 26 + 18

    bx = x + pad
    p.rrect(bx, by, 62, 34, 8, fill=INK)
    p.text(bx + 31, by + 17, "替换", F("sb", 12.5, "替换"), WHITE, anchor="mm")
    p.text(x + w - pad, by + 17, "取消", F("ui", 12.5, "取消"), (128, 134, 139), anchor="rm")
    return H

def main():
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "menu-components.png")
    probe = P()
    H_REPLACE = card_replace(probe, 0, 0, 404)
    row1 = 60 + H_REPLACE + 46
    row2 = 250
    H = 96 + row1 + 24 + row2 + 40

    p = P((W, H))
    p.text(40, 30, "Nudge · 组件与状态", F("sb", 20, "组件与状态"), INK)
    p.text(40, 62, "悬停补文案；润色给几个语气方向，点了就地重写；替换后一次撤回；深色主题跟随页面。",
           F("ui", 12.5, "悬停补文案"), (107, 114, 128))

    y1 = 96
    # ---- tile 1: hover ----
    tile(p, M, y1, TILE_W, row1)
    caption(p, M + 20, y1 + 20, 1, "悬停", "只读一个按钮，可编辑两个")
    cx = M + TILE_W / 2
    t1y = y1 + 108
    tb1w = 38
    toolbar(p, cx - tb1w / 2, t1y, hover=0, buttons=1)
    tooltip(p, cx - tb1w / 2 + 18, t1y, "翻译并解释")
    t2y = t1y + 76
    tb2w = 68
    toolbar(p, cx - tb2w / 2, t2y, hover=1, buttons=2)
    tooltip(p, cx - tb2w / 2 + 50, t2y, "润色并替换")
    note_y = y1 + row1 - 46
    p.text(M + 20, note_y, "只读：翻译；可编辑（输入框 / textarea / contenteditable）：翻译 + 润色。",
           F("ui", 11.5, "只读"), (128, 134, 139))
    p.text(M + 20, note_y + 19, "图标 18px，按钮 30×30，圆角 7，间距 2；tooltip 延迟 300ms，离开即消失。",
           F("ui", 11.5, "图标"), (128, 134, 139))

    # ---- tile 2: replace ----
    x2 = M + TILE_W + 24
    tile(p, x2, y1, TILE_W, row1)
    caption(p, x2 + 20, y1 + 20, 2, "润色", "先看，再换语气")
    card_replace(p, x2 + (TILE_W - 404) / 2, y1 + 56, 404)
    p.text(x2 + 20, y1 + row1 - 26, "不满意就点语气：同一张卡里就地重写，不叠新窗口；只有「替换」才写回页面。",
           F("ui", 11.5, "不满意就点语气"), (128, 134, 139))

    # ---- tile 3: toast ----
    y2 = y1 + row1 + 24
    tile(p, M, y2, TILE_W, row2)
    caption(p, M + 20, y2 + 20, 3, "替换之后", "一次撤回")
    fx, fy = M + 20, y2 + 62
    tw_ = TILE_W - 40
    repl = ("The difficulty with the attention economy is not a scarcity of material for observation, "
            "but rather that we are never granted sufficient time with any single object to comprehend it.")
    fr = F("serif", 13.5, repl)
    rlines = layout_tokens(repl, fr, tw_ - 32)
    panel_h = 20 + len(rlines) * 24 + 10
    p.rrect(fx, fy, tw_, panel_h, 10, fill=(250, 251, 252), outline=(238, 240, 242), width=1)
    for i, ln in enumerate(rlines):
        p.rect(fx + 14, fy + 16 + i * 24, line_width(ln) + 4, 22, (236, 247, 238))
    draw_lines(p, fx + 16, fy + 16, rlines, fr, (42, 44, 47), 24)

    toast_y = fy + panel_h + 14
    p.shadow(fx, toast_y, 132, 34, 9, alpha=40, blur=8, dy=3)
    p.rrect(fx, toast_y, 132, 34, 9, fill=(32, 33, 36))
    p.text(fx + 14, toast_y + 17, "已替换", F("sb", 12, "已替换"), (255, 255, 255), anchor="lm")
    p.text(fx + 132 - 14, toast_y + 17, "撤回", F("sb", 12, "撤回"), (138, 180, 248), anchor="rm")
    p.text(fx + 150, toast_y + 7, "5 秒内可点「撤回」；不弹确认框，不打断阅读。",
           F("ui", 11.5, "5 秒内可点撤回"), (128, 134, 139))

    # ---- tile 4: dark ----
    tile(p, x2, y2, TILE_W, row2, dark=True)
    caption(p, x2 + 20, y2 + 20, 4, "深色主题", "同一个标记，换一组色", dark=True)
    toolbar(p, x2 + 20, y2 + 66, hover=1, dark=True)
    dx = x2 + 170
    p.rrect(dx, y2 + 62, 398, 96, 12, fill=DARK_SURF, outline=DARK_LN, width=1)
    p.text(dx + 14, y2 + 74, "译文", F("sb", 10.5, "译文"), (128, 134, 139))
    p.text(dx + 14, y2 + 90, "它从不让我们在同一个东西上停留到足以理解它。",
           F("ui", 12.5, "它从不让我们"), (201, 205, 210))
    p.text(dx + 14, y2 + 114, "解释", F("sb", 10.5, "解释"), (128, 134, 139))
    p.text(dx + 40, y2 + 114, "问题不在选择太少，而在停留时间被切走。",
           F("ui", 11.5, "问题不在选择太少"), (154, 160, 166))
    p.text(x2 + 20, y2 + row2 - 24, "不另做开关：读站点的 prefers-color-scheme，再按页面底色兜底。",
           F("ui", 11.5, "不另做开关"), (127, 133, 139))

    p.img.save(out)
    print("saved", W, H, "row1", row1)

main()
