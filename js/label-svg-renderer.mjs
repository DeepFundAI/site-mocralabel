// Pure SVG renderer from unified layout panels (zero innerHTML injection; 100% WYSIWYG with PDF)

function escXml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderPanelSvgGroup(panel, offsetX, offsetY) {
  const parts = [];
  parts.push(`<g transform="translate(${offsetX.toFixed(2)},${offsetY.toFixed(2)})">`);
  parts.push(`<rect x="0" y="0" width="${panel.w.toFixed(2)}" height="${panel.h.toFixed(2)}" fill="#ffffff" stroke="#0f172a" stroke-width="1"/>`);

  for (const r of panel.rects || []) {
    const fill = r.fill || 'none';
    const stroke = r.stroke || 'none';
    const sw = r.strokeWidth || 0.8;
    parts.push(`<rect x="${r.x.toFixed(2)}" y="${r.y.toFixed(2)}" width="${r.w.toFixed(2)}" height="${r.h.toFixed(2)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`);
  }

  for (const l of panel.lines || []) {
    parts.push(`<line x1="${l.x1.toFixed(2)}" y1="${l.y1.toFixed(2)}" x2="${l.x2.toFixed(2)}" y2="${l.y2.toFixed(2)}" stroke="${l.color || '#94a3b8'}" stroke-width="${l.width || 0.6}"/>`);
  }

  for (const it of panel.items || []) {
    const anchor = it.align === 'center' ? 'middle' : it.align === 'right' ? 'end' : 'start';
    const weight = it.bold ? '700' : '400';
    const style = it.italic ? 'italic' : 'normal';
    parts.push(
      `<text x="${it.x.toFixed(2)}" y="${it.y.toFixed(2)}" text-anchor="${anchor}" font-family="Helvetica, Arial, sans-serif" font-size="${it.fs.toFixed(2)}" font-weight="${weight}" font-style="${style}" fill="${it.color || '#0f172a'}">${escXml(it.text)}</text>`
    );
  }

  parts.push('</g>');
  return parts.join('');
}

export function renderLabelSvg(layout) {
  if (!layout || !layout.fits || !layout.panels.length) {
    throw new Error('Cannot render SVG for blocked or overflowing layout.');
  }
  const gap = 14;
  const pad = 8;
  const panels = layout.panels;
  const totalW = panels.reduce((acc, p) => acc + p.w, 0) + gap * (panels.length - 1) + pad * 2;
  const maxH = Math.max(...panels.map((p) => p.h)) + pad * 2;

  let curX = pad;
  const groups = [];
  for (const p of panels) {
    groups.push(renderPanelSvgGroup(p, curX, pad));
    curX += p.w + gap;
  }

  return {
    widthPt: totalW,
    heightPt: maxH,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW.toFixed(2)} ${maxH.toFixed(2)}" width="${totalW.toFixed(2)}pt" height="${maxH.toFixed(2)}pt"><rect width="100%" height="100%" fill="#ffffff"/>${groups.join('')}</svg>`
  };
}
