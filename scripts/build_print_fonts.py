"""Joins the latin and latin-ext web fonts into one TTF each, for the printed sheet (PDFs can't use woff2).
Needs: pip install fonttools brotli. Run from the repository root after npm install."""
from pathlib import Path
from tempfile import TemporaryDirectory
from fontTools.merge import Merger
from fontTools.ttLib import TTFont

OUT = Path('src/ui/print/fonts')
FACES = {'body': 'atkinson-hyperlegible 400-normal', 'bold': 'atkinson-hyperlegible 700-normal', 'italic': 'atkinson-hyperlegible 400-italic', 'title': 'marcellus 400-normal'}
for name, face in FACES.items():
    family, style = face.split()
    with TemporaryDirectory() as tmp:
        parts = []
        for subset in ('latin', 'latin-ext'):
            font = TTFont(f'node_modules/@fontsource/{family}/files/{family}-{subset}-{style}.woff2')
            font.flavor = None
            for table in ('GSUB', 'GPOS', 'GDEF', 'STAT', 'DSIG'):
                if table in font: del font[table]
            path = f'{tmp}/{subset}.ttf'
            font.save(path)
            parts.append(path)
        Merger().merge(parts).save(OUT / f'{name}.ttf')
    print(name, (OUT / f'{name}.ttf').stat().st_size)
