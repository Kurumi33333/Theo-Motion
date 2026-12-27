"""Color-semantics coverage gate: the canvas must own the page, accents stay small.

Measured from real full-page renders of both generated routes:
- deep canvas family (ultramarine / cobalt): >= 60% of pixels
- light-blue accent family (cyan, surface, pale, ice, plate-signal): <= 10%
"""
import io
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PAGES = [("repository", ROOT / "preview/index.html"), ("picker", ROOT / "preview/preset-picker.html")]
CANVAS = (12, 26, 75)


def split(png_bytes):
    image = Image.open(io.BytesIO(png_bytes)).convert("RGB")
    pixels = list(image.getdata())
    total = len(pixels)
    deep = accent = frost = 0
    for r, g, b in pixels:
        if b > 200 and g > 150 and r < 200:
            accent += 1
        elif r > 200 and g > 215 and b > 225:
            frost += 1
        elif b >= 60 and r < 90 and g < 130 and b > r * 1.5 and b > g * 1.2:
            deep += 1
    return {
        "size": image.size,
        "canvas": image.getpixel((image.width - 4, image.height - 4)),
        "deep": deep / total * 100,
        "accent": accent / total * 100,
        "frost": frost / total * 100,
    }


with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
    for label, path in PAGES:
        errors = []
        page.on("pageerror", lambda e, sink=errors: sink.append(str(e)))
        page.goto(path.as_uri(), wait_until="domcontentloaded")
        page.evaluate("document.fonts && document.fonts.ready")
        page.wait_for_timeout(700)
        stats = split(page.screenshot(full_page=True))
        background = page.evaluate("getComputedStyle(document.body).backgroundColor")
        assert background == "rgb(12, 26, 75)", f"{label}: page base must be the ultramarine canvas, got {background}"
        assert stats["canvas"] == CANVAS, f"{label}: bottom corner must stay on canvas, got {stats['canvas']}"
        assert stats["deep"] >= 60.0, f"{label}: deep canvas too small ({stats['deep']:.2f}%)"
        assert stats["accent"] <= 10.0, f"{label}: accent coverage too high ({stats['accent']:.2f}%)"
        assert not errors, f"{label}: page errors {errors}"
        print(f"{label}: deep {stats['deep']:.2f}% · accent {stats['accent']:.2f}% · frost {stats['frost']:.2f}% · {stats['size'][0]}x{stats['size'][1]}")
    browser.close()
print("PASS color semantics: depth owns the canvas, light-blue accents stay highlight-only")
