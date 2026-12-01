"""The brand files (decision F1, spec section 4), from the design session's wordmarks.py, variant 2.

Writes public/brand/wordmark.svg (ink), wordmark-dark.svg (for dark grounds) and icon.svg (the
tilted pin on an ink tile). The wordmark is OUTLINED: each of the owner's monoline strokes (width
22, round caps, tracking -2 units) is drawn as a filled shape, so it renders the same in any tool.
Run scripts/brand_png.mjs afterwards for the PNG sizes and favicon.ico.
"""

from __future__ import annotations

import math
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "public" / "brand"
W = 11.0  # half the stroke width
INK, DARK = "#1d1d1f", "#f5f5f7"
GRAD = [(0, "#3b82f6"), (0.55, "#0ea5a4"), (1, "#22b55e")]


def f(x: float) -> str:
    return f"{x:.2f}".rstrip("0").rstrip(".")


def stadium(x: float, y1: float, y2: float) -> str:
    """A vertical stroke from y1 to y2 (y1 < y2) with round caps."""
    return f"M{f(x - W)} {f(y1)}A{f(W)} {f(W)} 0 0 1 {f(x + W)} {f(y1)}V{f(y2)}A{f(W)} {f(W)} 0 0 1 {f(x - W)} {f(y2)}Z"


def ring(cx: float, cy: float, r: float) -> str:
    """A circular stroke: outer and inner circles, filled even-odd."""
    o, i = r + W, r - W
    return (
        f"M{f(cx + o)} {f(cy)}A{f(o)} {f(o)} 0 1 0 {f(cx - o)} {f(cy)}A{f(o)} {f(o)} 0 1 0 {f(cx + o)} {f(cy)}Z"
        f"M{f(cx + i)} {f(cy)}A{f(i)} {f(i)} 0 1 0 {f(cx - i)} {f(cy)}A{f(i)} {f(i)} 0 1 0 {f(cx + i)} {f(cy)}Z"
    )


def arch(x0: float, x1: float, top: float) -> str:
    """Two verticals from the baseline up to `top`, joined over the top by a half circle (m, n)."""
    r = (x1 - x0) / 2
    o, i = r + W, r - W
    return (
        f"M{f(x0 - W)} 0V{f(top)}A{f(o)} {f(o)} 0 0 1 {f(x1 + W)} {f(top)}V0"
        f"A{f(W)} {f(W)} 0 0 1 {f(x1 - W)} 0V{f(top)}A{f(i)} {f(i)} 0 0 0 {f(x0 + W)} {f(top)}V0"
        f"A{f(W)} {f(W)} 0 0 1 {f(x0 - W)} 0Z"
    )


def e_bowl(cx: float, cy: float, r: float, end_deg: float) -> str:
    """The e's open bowl: from angle 0 round anticlockwise (screen) to end_deg, round caps."""
    o, i = r + W, r - W
    a = math.radians(end_deg)
    oe = (cx + o * math.cos(a), cy + o * math.sin(a))
    ie = (cx + i * math.cos(a), cy + i * math.sin(a))
    return (
        f"M{f(cx + o)} {f(cy)}A{f(o)} {f(o)} 0 1 0 {f(oe[0])} {f(oe[1])}"
        f"A{f(W)} {f(W)} 0 0 0 {f(ie[0])} {f(ie[1])}"
        f"A{f(i)} {f(i)} 0 1 1 {f(cx + i)} {f(cy)}"
        f"A{f(W)} {f(W)} 0 0 0 {f(cx + o)} {f(cy)}Z"
    )


def hbar(x1: float, x2: float, y: float) -> str:
    return f"M{f(x1)} {f(y - W)}H{f(x2)}A{f(W)} {f(W)} 0 0 1 {f(x2)} {f(y + W)}H{f(x1)}A{f(W)} {f(W)} 0 0 1 {f(x1)} {f(y - W)}Z"


def wordmark(ink: str) -> str:
    # The owner's strokes with each letter's tracking offset applied (wordmarks.py, track -2).
    end = math.degrees(math.atan2(26.47, 33.88))  # where the e's stroke stops
    letters = [
        arch(9, 67, -64),  # m, first arch
        arch(67, 125, -64),  # m, second arch
        ring(209, -50, 43),  # o
        ring(332, -50, 43),  # d, bowl
        stadium(375, -150, 0),  # d, stem
        hbar(416, 502, -50),  # e, bar
        e_bowl(459, -50, 43, end),  # e, bowl
        stadium(543, -150, 0),  # l
        stadium(589, -100, 52),  # p, stem
        ring(632, -50, 43),  # p, bowl
        "M705 -100H727V6L716 58L705 6Z",  # i: the stem tapering into a needle
        "M716 -111A11 11 0 0 1 716 -89A11 11 0 0 1 716 -111Z",  # i: the stem's round top
        arch(762, 834, -57),  # n
    ]
    stops = "".join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in GRAD)
    paths = "".join(f'<path d="{d}"/>' for d in letters)
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-30 -180 903 262" role="img" aria-label="Modelpin">'
        f'<defs><linearGradient id="h" gradientUnits="userSpaceOnUse" x1="-12" y1="0" x2="831" y2="0">{stops}</linearGradient></defs>'
        f'<g fill="{ink}" fill-rule="evenodd">{paths}</g>'
        '<circle cx="716" cy="-140.6" r="16.13" fill="url(#h)"/></svg>\n'
    )


def icon() -> str:
    """The pin alone, tilted 32 degrees so it never reads as the round 'i' of an information icon."""
    stops = "".join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in GRAD)
    return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">'
        f'<defs><linearGradient id="h" x1="0" y1="0" x2="1" y2="1">{stops}</linearGradient></defs>'
        f'<rect width="100" height="100" rx="23" fill="{INK}"/><g transform="rotate(32 50 52)">'
        '<path d="M45.2 38h9.6l-1.6 24L50 90l-3.2-28z" fill="#fff"/><rect x="41" y="34" width="18" height="7" rx="3.5" fill="#fff"/>'
        '<circle cx="50" cy="24" r="15" fill="url(#h)"/></g></svg>\n'
    )


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "wordmark.svg").write_text(wordmark(INK), encoding="utf-8")
    (OUT / "wordmark-dark.svg").write_text(wordmark(DARK), encoding="utf-8")
    (OUT / "icon.svg").write_text(icon(), encoding="utf-8")
    print("wrote wordmark.svg, wordmark-dark.svg, icon.svg")


if __name__ == "__main__":
    main()
