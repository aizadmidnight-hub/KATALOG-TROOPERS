"""Build GitHub Pages and group the shirt images by design and shirt type."""

import json
import re
import shutil
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "dist"
IMAGE_EXTENSIONS = {".avif", ".gif", ".jpeg", ".jpg", ".png", ".webp"}
COLLAR_SHORT = "collar-short-sleeve"
SHIRT_FOLDERS = (
    (COLLAR_SHORT, "images/collar-short-sleeve"),
    (COLLAR_SHORT, "images"),
    ("collar-long-sleeve", "images/collar-long-sleeve"),
    ("round-neck-short-sleeve", "images/round-neck-short-sleeve"),
    ("round-neck-long-sleeve", "images/round-neck-long-sleeve"),
)
EXAMPLE = {
    "name": "PRISON FIGHTER 2027",
    "image": "assets/contoh-prison-fighter-2027.jpg",
    "example": True,
}


def list_images(directory):
    if not directory.is_dir() or directory.is_symlink():
        return []
    return sorted(
        (
            path
            for path in directory.iterdir()
            if not path.name.startswith(".")
            and path.suffix.lower() in IMAGE_EXTENSIONS
            and path.is_file()
            and not path.is_symlink()
        ),
        key=lambda path: (path.name.casefold(), path.name),
    )


def catalog_item(name, image):
    title = re.sub(r"[-_\s]+", " ", name).strip()
    return {"name": (title or name).upper(), "image": image, "variants": {}}


def build_catalog():
    designs = {}
    for shirt_type, folder in SHIRT_FOLDERS:
        for image in list_images(ROOT / folder):
            if shirt_type == COLLAR_SHORT:
                # The published path is also the key for earlier Collar Short Sleeve orders.
                relative_path = Path("images") / image.name
            else:
                relative_path = image.relative_to(ROOT)
            image_url = quote(relative_path.as_posix())
            key = image.stem.casefold()
            item = designs.get(key)
            if item is None:
                item = catalog_item(image.stem, image_url)
                designs[key] = item
            destination = OUTPUT / relative_path
            if not destination.exists():
                destination.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(image, destination)
            item["variants"].setdefault(shirt_type, image_url)

    return sorted(designs.values(), key=lambda item: item["name"].casefold())


def main():
    if OUTPUT.exists():
        shutil.rmtree(OUTPUT)

    OUTPUT.mkdir()
    for filename in ("index.html", "config.js"):
        shutil.copyfile(ROOT / filename, OUTPUT / filename)

    shutil.copytree(ROOT / "assets", OUTPUT / "assets")
    (OUTPUT / "images").mkdir()
    designs = build_catalog()

    logo = ROOT / "assets" / "logo.png"
    data = {"logo": "assets/logo.png" if logo.is_file() else None, "designs": designs or [EXAMPLE]}
    (OUTPUT / "catalog-data.js").write_text(
        f"window.CATALOG = {json.dumps(data, ensure_ascii=True, indent=2)};\n",
        encoding="utf-8",
    )
    print(f"Katalog dibina dengan {len(designs)} design.")


if __name__ == "__main__":
    main()
