"""Generate clearly-marked SVG placeholders for the Gemini LTD reconstruction.

Every slot has a stable asset name so real licensed imagery can replace it 1:1.
Run:  .\\.venv\\Scripts\\python.exe gemini-ltd\\tools\\gen_assets.py
"""

from __future__ import annotations

from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "assets"
OUT.mkdir(parents=True, exist_ok=True)

SCENE = """<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" role="img" aria-label="{label} placeholder">
  <defs>
    <radialGradient id="v" cx="22%" cy="15%" r="85%">
      <stop offset="0" stop-color="#211636"/>
      <stop offset=".55" stop-color="#0d0a14"/>
      <stop offset="1" stop-color="#050507"/>
    </radialGradient>
    <radialGradient id="o" cx="88%" cy="78%" r="55%">
      <stop offset="0" stop-color="#f97316" stop-opacity=".38"/>
      <stop offset=".6" stop-color="#f97316" stop-opacity=".08"/>
      <stop offset="1" stop-color="#f97316" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="s" cx="50%" cy="46%" r="42%">
      <stop offset="0" stop-color="#26202f"/>
      <stop offset=".75" stop-color="#0b0910"/>
      <stop offset="1" stop-color="#060509"/>
    </radialGradient>
  </defs>
  <rect width="{w}" height="{h}" fill="url(#v)"/>
  <rect width="{w}" height="{h}" fill="url(#o)"/>
  <ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="url(#s)"/>
  <ellipse cx="{cx}" cy="{cy}" rx="{rx2}" ry="{ry2}" fill="none" stroke="#a78bfa" stroke-opacity=".18"/>
  <ellipse cx="{cx}" cy="{cy}" rx="{rx3}" ry="{ry3}" fill="none" stroke="#f97316" stroke-opacity=".16" transform="rotate(-18 {cx} {cy})"/>
  <circle cx="{dx}" cy="{dy}" r="{dr}" fill="#f97316" fill-opacity=".55">
    <animate attributeName="fill-opacity" values=".45;.65;.45" dur="6s" repeatCount="indefinite"/>
  </circle>
  <text x="28" y="{ty1}" font-family="Arial, sans-serif" font-size="15" fill="#ffffff" fill-opacity=".5">{name}</text>
  <text x="28" y="{ty2}" font-family="Arial, sans-serif" font-size="11" letter-spacing="1.5" fill="#f97316" fill-opacity=".85">PLACEHOLDER - REPLACE WITH LICENSED IMAGERY</text>
</svg>
"""

LOGO = """<svg xmlns="http://www.w3.org/2000/svg" width="240" height="80" viewBox="0 0 240 80" role="img" aria-label="{label} logo placeholder">
  <rect width="240" height="80" fill="none"/>
  <circle cx="30" cy="40" r="12" fill="none" stroke="#a78bfa" stroke-opacity=".5"/>
  <circle cx="30" cy="40" r="4" fill="#f97316" fill-opacity=".7"/>
  <text x="54" y="46" font-family="Arial, sans-serif" font-size="15" font-weight="700" fill="#ffffff" fill-opacity=".75">{label}</text>
  <text x="54" y="62" font-family="Arial, sans-serif" font-size="8" letter-spacing="1.2" fill="#f97316" fill-opacity=".7">LOGO PLACEHOLDER</text>
</svg>
"""

PATTERN = """<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024" role="img" aria-label="hero brand pattern placeholder">
  <rect width="1024" height="1024" fill="#0b0a10"/>
  <g fill="none" stroke="#ffffff" stroke-opacity=".06">
    {rings}
  </g>
  <g fill="#ffffff" fill-opacity=".05">
    {diamonds}
  </g>
  <text x="32" y="984" font-family="Arial, sans-serif" font-size="18" fill="#ffffff" fill-opacity=".45">hero-brand-pattern</text>
  <text x="32" y="1008" font-family="Arial, sans-serif" font-size="13" letter-spacing="1.5" fill="#f97316" fill-opacity=".85">PLACEHOLDER - REPLACE WITH LICENSED PATTERN ARTWORK</text>
</svg>
"""


def scene(name: str, w: int = 800, h: int = 600, scale: float = 1.0) -> None:
    cx, cy = int(w * 0.56), int(h * 0.44)
    svg = SCENE.format(
        w=w,
        h=h,
        name=name,
        label=name.replace("-", " "),
        cx=cx,
        cy=cy,
        rx=int(w * 0.3 * scale),
        ry=int(h * 0.36 * scale),
        rx2=int(w * 0.36 * scale),
        ry2=int(h * 0.42 * scale),
        rx3=int(w * 0.42 * scale),
        ry3=int(h * 0.3 * scale),
        dx=int(w * 0.85),
        dy=int(h * 0.5),
        dr=int(min(w, h) * 0.09 * scale),
        ty1=h - 42,
        ty2=h - 22,
    )
    (OUT / f"{name}.svg").write_text(svg, encoding="utf-8")


def logo(name: str, label: str) -> None:
    (OUT / f"{name}.svg").write_text(LOGO.format(label=label), encoding="utf-8")


def main() -> None:
    scene("founder", 480, 560, 0.9)
    for i in range(1, 7):
        scene(f"service-{i:02d}-image")
    for i in range(1, 5):
        scene(f"why-{i:02d}-image", 640, 420)
    for i in range(1, 6):
        scene(f"project-{i:02d}-cover", 900, 620, 1.05)
    for i in range(1, 4):
        scene(f"insight-{i:02d}-image", 720, 420)

    partners = [
        "Ta' Spiru Barber",
        "Ta' Spiru Carwash",
        "Mediterranean Properties",
        "Yami Yabi",
        "Collins Stationery",
        "Aesthetics by Lourdes",
        "LA Rentals",
        "Alma Restaurant",
        "The Honest One",
        "Bodyshape Wellness",
        "Tghanniqa Candles",
        "Portofino Developments",
        "KB Structures",
    ]
    for i, p in enumerate(partners, 1):
        logo(f"partner-{i:02d}-logo", p)

    rings = "\n    ".join(
        f'<circle cx="512" cy="512" r="{r}"/>' for r in range(60, 520, 48)
    )
    diamonds = "\n    ".join(
        f'<rect x="{x}" y="{y}" width="26" height="26" transform="rotate(45 {x + 13} {y + 13})"/>'
        for x in range(60, 960, 120)
        for y in range(60, 960, 120)
    )
    (OUT / "hero-brand-pattern.svg").write_text(
        PATTERN.format(rings=rings, diamonds=diamonds), encoding="utf-8"
    )
    (OUT / "hero-orbit-glow.svg").write_text(
        """<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800" role="img" aria-label="hero orbit glow placeholder">
  <defs>
    <radialGradient id="o" cx="72%" cy="46%" r="30%">
      <stop offset="0" stop-color="#fdba74" stop-opacity=".9"/>
      <stop offset=".35" stop-color="#f97316" stop-opacity=".35"/>
      <stop offset="1" stop-color="#f97316" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="p" cx="24%" cy="40%" r="35%">
      <stop offset="0" stop-color="#7c3aed" stop-opacity=".45"/>
      <stop offset="1" stop-color="#7c3aed" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="800" fill="none"/>
  <rect width="1200" height="800" fill="url(#p)"/>
  <rect width="1200" height="800" fill="url(#o)"/>
  <ellipse cx="600" cy="400" rx="420" ry="150" fill="none" stroke="#ffffff" stroke-opacity=".16"/>
  <ellipse cx="600" cy="400" rx="500" ry="180" fill="none" stroke="#ffffff" stroke-opacity=".09" transform="rotate(-12 600 400)"/>
  <text x="32" y="768" font-family="Arial, sans-serif" font-size="18" fill="#ffffff" fill-opacity=".45">hero-orbit-glow</text>
  <text x="32" y="790" font-family="Arial, sans-serif" font-size="13" letter-spacing="1.5" fill="#f97316" fill-opacity=".85">PLACEHOLDER - REPLACE WITH LICENSED ARTWORK</text>
</svg>""",
        encoding="utf-8",
    )
    print(f"Wrote {len(list(OUT.glob('*.svg')))} placeholder SVGs to {OUT}")


if __name__ == "__main__":
    main()
