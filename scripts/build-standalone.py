#!/usr/bin/env python3
import base64
import glob
import io
import os
import re
import sys
from PIL import Image

ROOT = "/home/antigravity/catalogo-maquetas-3d"
DIST = os.path.join(ROOT, "dist")
OUT_HTML = os.path.join(ROOT, "catalogo-portable.html")


def main() -> None:
    index_path = os.path.join(DIST, "index.html")
    css_files = sorted(glob.glob(os.path.join(DIST, "assets", "index-*.css")))
    js_files = sorted(glob.glob(os.path.join(DIST, "assets", "index-*.js")))

    if not os.path.exists(index_path) or not css_files or not js_files:
        print("Missing dist/index.html, CSS, or JS bundle", file=sys.stderr)
        sys.exit(1)

    with open(index_path, "r", encoding="utf-8") as f:
        html = f.read()
    with open(css_files[0], "r", encoding="utf-8") as f:
        css = f.read()
    with open(js_files[0], "r", encoding="utf-8") as f:
        js = f.read()

    # Encode all 21 PNG images as lightweight WebP data URIs
    png_files = sorted(glob.glob(os.path.join(DIST, "images", "*.png")))
    if len(png_files) != 21:
        print(f"Expected 21 PNG images in dist/images, found {len(png_files)}", file=sys.stderr)
        sys.exit(1)

    replaced_count = 0
    total_webp_bytes = 0
    for png_path in png_files:
        name = os.path.basename(png_path)
        im = Image.open(png_path).convert("RGB")
        target_size = (840, 472) if "hero" in name else (520, 390)
        im = im.resize(target_size, Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        im.save(buf, format="WEBP", quality=80, method=6)
        raw = buf.getvalue()
        total_webp_bytes += len(raw)
        data_uri = "data:image/webp;base64," + base64.b64encode(raw).decode("ascii")

        ref = f"./images/{name}"
        if ref not in js:
            print(f"Missing image reference {ref} in JS bundle", file=sys.stderr)
            sys.exit(1)
        js = js.replace(ref, data_uri)
        replaced_count += 1

    assert replaced_count == 21, f"Replaced {replaced_count}/21 image refs"
    assert "./images/" not in js, "Leftover ./images/ reference in JS bundle"

    # Escape </script inside JS string literals so inline <script> never closes prematurely
    js = re.sub(r"</script", r"<\\/script", js, flags=re.IGNORECASE)

    # Strip external Google Fonts links and external asset links
    html = re.sub(
        r'<link\b[^>]*href=["\']https://fonts\.(?:googleapis|gstatic)\.com[^"\']*["\'][^>]*>\s*',
        "",
        html,
        flags=re.IGNORECASE,
    )
    html = re.sub(
        r'<script\b[^>]*src=["\'][^"\']*assets/index-[^"\']*["\'][^>]*>\s*</script>\s*',
        "",
        html,
        flags=re.IGNORECASE,
    )
    html = re.sub(
        r'<link\b[^>]*href=["\'][^"\']*assets/index-[^"\']*["\'][^>]*>\s*',
        "",
        html,
        flags=re.IGNORECASE,
    )

    # Inject inline CSS in <head> and inline JS before </body>
    style_tag = f"<style>\n{css}\n</style>\n"
    script_tag = f"<script>\n{js}\n</script>\n"

    assert "</head>" in html and "</body>" in html
    html = html.replace("</head>", f"{style_tag}  </head>", 1)
    html = html.replace("</body>", f"{script_tag}  </body>", 1)

    standalone = f"<!-- STANDALONE_SYNC_TOKEN -->\n{html}"

    for forbidden in ("makerworld.com", "printables.com", "thingiverse.com", "fonts.googleapis.com"):
        if forbidden in standalone.lower():
            print(f"Forbidden domain found in standalone output: {forbidden}", file=sys.stderr)
            sys.exit(1)

    with open(OUT_HTML, "w", encoding="utf-8") as f:
        f.write(standalone)

    size_kb = os.path.getsize(OUT_HTML) / 1024
    print(
        f"BUILT {OUT_HTML} ({size_kb:.1f} KB; {replaced_count} WebP images = {total_webp_bytes/1024:.1f} KB raw)"
    )


if __name__ == "__main__":
    main()
