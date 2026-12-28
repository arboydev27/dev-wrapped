"""Packs out/cards/*.png into a 4:5 PDF for a LinkedIn document post."""
from pathlib import Path
from PIL import Image
out = Path(__file__).resolve().parent.parent / "out"
pages = [Image.open(p).convert("RGB") for p in sorted((out / "cards").glob("*.png"))]
pages[0].save(out / "arboy-2026-carousel.pdf", save_all=True, append_images=pages[1:], resolution=144, quality=93)
print(len(pages), pages[0].size)
