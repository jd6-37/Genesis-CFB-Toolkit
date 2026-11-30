"""Press Start Numerals: Press Start 2P with every glyph moved down 1/8 em, so its figures stand on the baseline
(user, 2026-11-30: "The pixel font is raised off the baseline. Fix it everywhere"). The original's ink starts
125 units above the baseline with nothing below it. Renamed (the OFL reserves "Press Start 2P" for the
original). Run: python3 cli/pixelfont.py (needs fontTools and brotli); writes src/ui/fonts/."""
import shutil, sys
from fontTools.ttLib import TTFont
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen

SRC = 'node_modules/@fontsource/press-start-2p/files/press-start-2p-latin-400-normal.woff2'
OUT = 'src/ui/fonts/press-start-numerals.woff2'
DROP = 125
f = TTFont(SRC)
gs = f.getGlyphSet()
glyf = f['glyf']
for name in f.getGlyphOrder():
    pen = TTGlyphPen(gs)
    gs[name].draw(TransformPen(pen, (1, 0, 0, 1, 0, -DROP)))
    glyf[name] = pen.glyph()
glyf.ensureDecompiled() if hasattr(glyf, 'ensureDecompiled') else None
for name in f.getGlyphOrder():
    glyf[name].recalcBounds(glyf)
f['hhea'].ascent, f['hhea'].descent = 1000 - DROP, -DROP
os2 = f['OS/2']
os2.sTypoAscender, os2.sTypoDescender = 1000 - DROP, -DROP
os2.usWinAscent, os2.usWinDescent = 1000 - DROP, max(os2.usWinDescent, DROP)
for rec in f['name'].names:
    if rec.nameID in (1, 3, 4, 6, 16, 18):
        s = rec.toUnicode().replace('Press Start 2P', 'Press Start Numerals').replace('PressStart2P', 'PressStartNumerals')
        rec.string = s
f.flavor = 'woff2'
f.save(OUT)
shutil.copy('node_modules/@fontsource/press-start-2p/LICENSE', 'src/ui/fonts/OFL-press-start-numerals.txt')
print('wrote', OUT)
