"""Render the Nudge brand icons as PNGs from the SVG geometry (line + echo + dot)."""

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "icons"
STORE_OUT = ROOT / "docs" / "store" / "edge"
GREY = (0x5F, 0x63, 0x68, 255)
SS = 8  # supersample factor


def rounded(draw, box, radius, fill):
    draw.rounded_rectangle(box, radius=radius, fill=fill)


def render(size: int, echo: bool) -> Image.Image:
    scale = size / 32.0
    canvas = Image.new("RGBA", (size * SS, size * SS), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)

    def px(v: float) -> float:
        return v * scale * SS

    def box(x, y, w, h):
        return [px(x), px(y), px(x + w), px(y + h)]

    if echo:
        ghost = (0x5F, 0x63, 0x68, int(255 * 0.18))
        rounded(draw, box(8, 24, 20, 6), px(3), ghost)

    rounded(draw, box(2, 14, 20, 6), px(3), GREY)
    draw.ellipse(box(22, 4, 8, 8), fill=GREY)

    return canvas.resize((size, size), Image.LANCZOS)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for size in (16, 32, 48, 128):
        img = render(size, echo=size != 16)
        img.save(OUT / f"icon-{size}.png")
        print(f"icon-{size}.png")
    STORE_OUT.mkdir(parents=True, exist_ok=True)
    render(300, echo=True).save(STORE_OUT / "logo-300.png")
    print("docs/store/edge/logo-300.png")


if __name__ == "__main__":
    main()
