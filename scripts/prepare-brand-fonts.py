"""Prepare licensed, same-origin webfonts for the Fluxian release."""
from pathlib import Path
from tempfile import TemporaryDirectory
import shutil
import tarfile
import urllib.request
import zipfile

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / "public/assets/fonts"
DEST.mkdir(parents=True, exist_ok=True)


def download(url, target):
    request = urllib.request.Request(url, headers={"User-Agent": "Fluxian-site-build"})
    with urllib.request.urlopen(request, timeout=120) as response, target.open("wb") as out:
        shutil.copyfileobj(response, out)


with TemporaryDirectory() as folder:
    tmp = Path(folder)
    plex = tmp / "plex.tgz"
    download("https://registry.npmjs.org/@fontsource/ibm-plex-mono/-/ibm-plex-mono-5.3.2.tgz", plex)
    with tarfile.open(plex) as archive:
        for suffix, name in [
            ("/files/ibm-plex-mono-latin-400-normal.woff2", "ibm-plex-mono.woff2"),
            ("/LICENSE", "IBM-Plex-OFL.txt"),
        ]:
            member = next(m for m in archive.getmembers() if m.name.endswith(suffix))
            (DEST / name).write_bytes(archive.extractfile(member).read())
    glow = tmp / "glow.zip"
    download("https://github.com/welai/glow-sans/releases/download/v0.93/GlowSansSC-Normal-v0.93.zip", glow)
    with zipfile.ZipFile(glow) as archive:
        regular = next(n for n in archive.namelist() if n.lower().endswith("regular.otf"))
        source = tmp / "regular.otf"
        source.write_bytes(archive.read(regular))
        light = next(n for n in archive.namelist() if n.lower().endswith("light.otf") and not n.lower().endswith(("extralight.otf", "ultralight.otf")))
        light_source = tmp / "light.otf"
        light_source.write_bytes(archive.read(light))

    # Retain site glyphs, ASCII and common punctuation; use the system fallback for other glyphs.
    chars = set(chr(i) for i in range(32, 127))
    for directory in (ROOT / "src", ROOT / "public/admin/resources"):
        for path in directory.rglob("*"):
            if path.is_file() and path.suffix in {".astro", ".ts", ".js", ".json", ".md", ".mdx", ".html"}:
                chars.update(c for c in path.read_text(encoding="utf-8") if ord(c) >= 32 and not c.isspace())
    chars.add("　")
    font = TTFont(source)
    options = subset.Options()
    options.name_IDs = ["*"]
    options.name_legacy = True
    options.name_languages = ["*"]
    sub = subset.Subsetter(options=options)
    sub.populate(text="".join(sorted(chars)))
    sub.subset(font)
    # A subset is a modified font; use a distinct family name, retaining copyright and license metadata.
    names = {1: "Fluxian Glow", 2: "Regular", 3: "FluxianGlow-Regular", 4: "Fluxian Glow Regular",
             6: "FluxianGlow-Regular", 16: "Fluxian Glow", 17: "Regular", 21: "Fluxian Glow", 22: "Regular"}
    for record in font["name"].names:
        if record.nameID in names:
            record.string = names[record.nameID].encode(record.getEncoding(), errors="replace")
    font.flavor = "woff2"
    font.save(DEST / "fluxian-glow.woff2")
    light_font = TTFont(light_source)
    light_subset = subset.Subsetter(options=options)
    light_subset.populate(text="浔川")
    light_subset.subset(light_font)
    light_names = {1: "Fluxian Glow Light", 2: "Light", 3: "FluxianGlow-Light",
                   4: "Fluxian Glow Light", 6: "FluxianGlow-Light", 16: "Fluxian Glow Light",
                   17: "Light", 21: "Fluxian Glow Light", 22: "Light"}
    for record in light_font["name"].names:
        if record.nameID in light_names:
            record.string = light_names[record.nameID].encode(record.getEncoding(), errors="replace")
    light_font.flavor = "woff2"
    light_font.save(DEST / "fluxian-glow-light.woff2")
    download("https://raw.githubusercontent.com/welai/glow-sans/v0.93/OFL.txt", DEST / "Glow-Sans-OFL.txt")
    print("Prepared webfonts:", [(p.name, p.stat().st_size) for p in DEST.iterdir()])
