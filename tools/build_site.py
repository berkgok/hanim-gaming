"""Yayına hazır site klasörünü ve zip'ini üretir.

    python tools/build_site.py

Çıktı:
    yayin/site/               -> Netlify / Cloudflare Pages'e sürüklenecek klasör
    yayin/hanim-gaming.zip    -> aynı içerik, zip olarak

Sadece sitenin kendisi kopyalanır; .claude/, tools/ ve notlar yayına girmez.
"""
import os
import shutil
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "yayin")
SITE = os.path.join(OUT, "site")
ZIP = os.path.join(OUT, "hanim-gaming.zip")
# _headers: Netlify ve Cloudflare Pages'in okuduğu başlık dosyası (manifest'in MIME türü için).
INCLUDE = ["index.html", "manifest.webmanifest", "_headers", "assets", "games"]


def main():
    if os.path.isdir(SITE):
        shutil.rmtree(SITE)
    os.makedirs(SITE)
    for name in INCLUDE:
        src = os.path.join(ROOT, name)
        dst = os.path.join(SITE, name)
        if os.path.isdir(src):
            shutil.copytree(src, dst)
        else:
            shutil.copy2(src, dst)

    count = 0
    size = 0
    with zipfile.ZipFile(ZIP, "w", zipfile.ZIP_DEFLATED) as zf:
        for folder, _dirs, files in os.walk(SITE):
            for file in sorted(files):
                path = os.path.join(folder, file)
                zf.write(path, os.path.relpath(path, SITE).replace(os.sep, "/"))
                count += 1
                size += os.path.getsize(path)

    print(f"{count} dosya, {size / 1024:.0f} KB")
    print(f"Klasör: {SITE}")
    print(f"Zip:    {ZIP}")


if __name__ == "__main__":
    main()
