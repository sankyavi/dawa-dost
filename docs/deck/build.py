#!/usr/bin/env python3
"""Build docs/strategy-deck.html: a standalone, single-file HTML version of the strategy deck.

Sources live next to this script (deck.json, deck.css, slides/*.html, in the Slides artifact's format).
Slides-only elements are converted for plain browsers: <x-icon> → inline SVG, <x-connector> → inline SVG arrows.
Usage: python3 docs/deck/build.py
"""
import html, json, re
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "strategy-deck.html"

# Stroke icons (24×24, currentColor), Lucide-style.
ICONS = {
    "Activity": '<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>',
    "Clock": '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    "Book": '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
    "Home": '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
    "CheckCircle": '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
    "Chat": '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>',
    "Users": '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    "Lock": '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    "Search": '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
    "Verified": '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/>',
    "Database": '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/>',
    "Trust": '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>',
}

def icon(m):
    name, attrs = m.group(1), m.group(2)
    if name not in ICONS:
        raise SystemExit(f"no SVG for icon {name!r}: add it to ICONS")
    return (f'<svg {attrs.strip()} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" '
            f'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{ICONS[name]}</svg>')

ARROW_HEAD = ('<defs><marker id="head-{id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" '
              'orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>')

def convert(slide_id, src):
    src = re.sub(r'<x-icon name="(\w+)"([^>]*)></x-icon>', icon, src)
    # Connectors with coordinates (flywheel): gather into one overlay SVG inside their parent.
    coords = re.findall(r'<x-connector x1="(\d+)" y1="(\d+)" x2="(\d+)" y2="(\d+)"[^>]*class="([^"]*)"[^>]*style="([^"]*)"[^>]*></x-connector>\n?', src)
    if coords:
        src = re.sub(r'<x-connector x1=[^>]*></x-connector>\n?', '', src)
        lines = "".join(
            f'<line x1="{a}" y1="{b}" x2="{c}" y2="{d}" stroke="currentColor" stroke-width="4" marker-end="url(#head-{slide_id})"/>'
            for a, b, c, d, _, _ in coords)
        overlay = (f'<svg class="lines fade" style="--i:1" width="1664" height="540" viewBox="0 0 1664 540" aria-hidden="true">'
                   f'{ARROW_HEAD.format(id=slide_id)}{lines}</svg>\n')
        src = src.replace('<div class="wheel">\n', '<div class="wheel">\n' + overlay, 1)
    # Flow connectors (between step cards): a short horizontal arrow.
    def flow(m):
        cls, style = m.group(1), m.group(2)
        return (f'<svg class="{cls}" style="{style}" viewBox="0 0 72 24" aria-hidden="true">{ARROW_HEAD.format(id=slide_id + str(flow.n))}'
                f'<line x1="4" y1="12" x2="64" y2="12" stroke="currentColor" stroke-width="4" marker-end="url(#head-{slide_id}{flow.n})"/></svg>')
    flow.n = 0
    def flow_counted(m):
        flow.n += 1
        return flow(m)
    src = re.sub(r'<x-connector head="end" class="([^"]*)" style="([^"]*)"></x-connector>', flow_counted, src)
    if "<x-" in src:
        raise SystemExit(f"{slide_id}: unconverted Slides element left")
    return src

VIEWER_CSS = """
* { margin: 0; }
html, body { height: 100%; background: #0B1F1C; overflow: hidden; }
#stage { position: absolute; left: 50%; top: 50%; width: 1920px; height: 1080px; transform-origin: 0 0; }
#stage > section { position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; box-sizing: border-box; overflow: hidden; }
#stage > section:not(.active) { display: none; }
h1 { font-size: 96px; } h2 { font-size: 64px; } h3 { font-size: 44px; }
aside { display: none; }
ul { margin: 0; }
table { border-collapse: collapse; }
table.t td { border-bottom: 1px solid #0F3B3622; }
svg.arrow { width: 72px; height: 24px; align-self: center; flex: none; color: #9A5212; }
.wheel svg.lines { position: absolute; left: 0; top: 0; color: #F0A43A; }
#bar { position: fixed; left: 0; bottom: 0; height: 4px; background: #E8962E; transition: width 200ms; }
#hint { position: fixed; right: 16px; bottom: 12px; font: 14px/1.4 system-ui, sans-serif; color: #9DBDB7; opacity: .8; }
#notes { position: fixed; left: 0; right: 0; bottom: 0; max-height: 40vh; overflow: auto; background: #0F3B36F2; color: #FBF7F0;
  font: 20px/1.5 system-ui, sans-serif; padding: 20px 32px 28px; display: none; }
#notes.on { display: block; }
@media print {
  html, body { height: auto; overflow: visible; background: none; }
  @page { size: 1920px 1080px; margin: 0; }
  #stage { position: static; transform: none !important; width: auto; height: auto; }
  #stage > section, #stage > section:not(.active) { display: flex; position: relative; page-break-after: always; break-after: page; }
  .fragment { opacity: 1 !important; transform: none !important; }
  .rise, .fade { animation: none !important; }
  #bar, #hint, #notes { display: none !important; }
}
"""

VIEWER_OVERRIDES = """
.foot .pnum::after { content: none; }
"""

VIEWER_JS = """
(() => {
  const slides = [...document.querySelectorAll('#stage > section')];
  const stage = document.getElementById('stage'), bar = document.getElementById('bar'), notes = document.getElementById('notes');
  slides.forEach((s, i) => s.querySelectorAll('.pnum').forEach(p => p.textContent = i + 1));
  let cur = 0;
  const frags = s => [...s.querySelectorAll('.fragment')];
  function fit() {
    const k = Math.min(innerWidth / 1920, innerHeight / 1080);
    stage.style.transform = `scale(${k}) translate(-50%, -50%)`;
    stage.style.transformOrigin = '0 0';
  }
  function show(i, fragsVisible) {
    cur = Math.max(0, Math.min(slides.length - 1, i));
    slides.forEach((s, j) => s.classList.toggle('active', j === cur));
    frags(slides[cur]).forEach(f => f.classList.toggle('visible', !!fragsVisible));
    bar.style.width = ((cur + 1) / slides.length * 100) + '%';
    const a = slides[cur].querySelector('aside'); notes.textContent = a ? a.textContent : '';
    history.replaceState(null, '', '#' + (cur + 1));
  }
  function next() {
    const hidden = frags(slides[cur]).filter(f => !f.classList.contains('visible'));
    if (hidden.length) hidden[0].classList.add('visible'); else if (cur < slides.length - 1) show(cur + 1);
  }
  function prev() {
    const shown = frags(slides[cur]).filter(f => f.classList.contains('visible'));
    if (shown.length) shown[shown.length - 1].classList.remove('visible'); else if (cur > 0) show(cur - 1, true);
  }
  addEventListener('keydown', e => {
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); next(); }
    else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); prev(); }
    else if (e.key === 'Home') show(0); else if (e.key === 'End') show(slides.length - 1, true);
    else if (e.key === 'n' || e.key === 'N') notes.classList.toggle('on');
    else if (e.key === 'f' || e.key === 'F') document.documentElement.requestFullscreen?.();
  });
  addEventListener('click', e => { if (!notes.contains(e.target)) (e.clientX < innerWidth / 3 ? prev : next)(); });
  addEventListener('resize', fit);
  fit();
  show((parseInt(location.hash.slice(1), 10) || 1) - 1);
})();
"""

def main():
    deck = json.loads((HERE / "deck.json").read_text())
    css = (HERE / "deck.css").read_text()
    fonts = "".join(f'<link rel="stylesheet" href="{html.escape(f["href"])}">\n' for f in deck["faces"].values() if "href" in f)
    slides = []
    for sid in deck["order"]:
        src = (HERE / "slides" / f"{sid}.html").read_text().strip()
        slides.append(convert(sid, src))
    page = f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(deck["title"])}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
{fonts}<style>
{VIEWER_CSS}
/* ---- deck.css ---- */
{css}
/* ---- viewer overrides (after deck.css so they win) ---- */
{VIEWER_OVERRIDES}
</style>
</head>
<body>
<!-- Generated by docs/deck/build.py from docs/deck/. Edit the sources there, then rebuild. -->
<div id="stage">
{chr(10).join(slides)}
</div>
<div id="bar"></div>
<div id="hint">← → or click · N notes · F full screen · Ctrl/Cmd+P for PDF</div>
<div id="notes"></div>
<script>{VIEWER_JS}</script>
</body>
</html>
"""
    OUT.write_text(page)
    print(f"wrote {OUT} ({len(slides)} slides, {len(page):,} bytes)")

if __name__ == "__main__":
    main()
