"""Build the static GitHub Pages website and derive the catalog from image filenames."""

import json
import re
import shutil
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "dist"
IMAGE_EXTENSIONS = {".avif", ".gif", ".jpeg", ".jpg", ".png", ".webp"}
EXAMPLE = {
    "name": "PRISON FIGHTER 2027",
    "image": "assets/contoh-prison-fighter-2027.jpg",
    "example": True,
}


def catalog_item(image):
    title = re.sub(r"[-_\s]+", " ", image.stem).strip()
    return {"name": (title or image.stem).upper(), "image": f"images/{quote(image.name)}"}


def main():
    if OUTPUT.exists():
        shutil.rmtree(OUTPUT)

    OUTPUT.mkdir()
    for filename in ("index.html", "config.js"):
        shutil.copyfile(ROOT / filename, OUTPUT / filename)

    shutil.copytree(ROOT / "assets", OUTPUT / "assets")
    (OUTPUT / "images").mkdir()

    images = sorted((ROOT / "images").iterdir(), key=lambda path: path.name.casefold())
    designs = []
    for image in images:
        if image.name.startswith(".") or image.suffix.lower() not in IMAGE_EXTENSIONS:
            continue
        if not image.is_file() or image.is_symlink():
            continue
        shutil.copyfile(image, OUTPUT / "images" / image.name)
        designs.append(catalog_item(image))

    logo = ROOT / "assets" / "logo.png"
    data = {"logo": "assets/logo.png" if logo.is_file() else None, "designs": designs or [EXAMPLE]}
    (OUTPUT / "catalog-data.js").write_text(
        f"window.CATALOG = {json.dumps(data, ensure_ascii=True, indent=2)};\n",
        encoding="utf-8",
    )
    print(f"Katalog dibina dengan {len(designs)} gambar design.")


if __name__ == "__main__":
    main()
