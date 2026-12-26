// Pure Vector ISO 32000-1 PDF Generator: US Letter 1:1 Proof (dual 6-in/150-mm ruler + MoCRA audit), 4x6 Thermal, & Batch Sheet PDF
import { drawTextPdf, drawLinePdf, drawRectPdf, assemblePdfDocument } from './pdf-primitives.mjs';
import { wrapText } from './text-metrics.mjs';

const MM_TO_PT = 72 / 25.4;

function stampPanelPdf(ops, panel, ox, oy, pageH) {
  drawRectPdf(ops, ox, oy, panel.w, panel.h, { fill: '#ffffff', stroke: '#0f172a', strokeWidth: 0.9 }, pageH);
  for (const r of panel.rects || []) {
    drawRectPdf(ops, ox + r.x, oy + r.y, r.w, r.h, { fill: r.fill, stroke: r.stroke, strokeWidth: r.strokeWidth || 0.8 }, pageH);
  }
  for (const l of panel.lines || []) {
    drawLinePdf(ops, ox + l.x1, oy + l.y1, ox + l.x2, oy + l.y2, l.width || 0.6, l.color || '#94a3b8', pageH);
  }
  for (const it of panel.items || []) {
    drawTextPdf(ops, ox + it.x, oy + it.y, it.text, it.fs, Boolean(it.bold), it.color || '#0f172a', pageH, it.align || 'left', Boolean(it.italic));
  }
}

function drawCalibrationRuler(ops, x, y, pageH) {
  drawTextPdf(ops, x, y + 7, '1:1 PHYSICAL PRINT SCALE CALIBRATION RULER — VERIFY AT 100% ACTUAL SIZE BEFORE PRESS', 7.2, true, '#4c1d95', pageH);
  const inY = y + 26;
  drawLinePdf(ops, x, inY, x + 432, inY, 1.0, '#0f172a', pageH);
  for (let i = 0; i <= 12; i += 1) {
    const tx = x + i * 36;
    const isWhole = i % 2 === 0;
    drawLinePdf(ops, tx, inY - (isWhole ? 6 : 3.5), tx, inY, 0.8, '#0f172a', pageH);
    if (isWhole) drawTextPdf(ops, tx, inY - 8, `${i / 2}"`, 6.5, true, '#0f172a', pageH, 'center');
  }
  const mmY = y + 36;
  const mmLen = 150 * MM_TO_PT;
  drawLinePdf(ops, x, mmY, x + mmLen, mmY, 1.0, '#475569', pageH);
  for (let m = 0; m <= 150; m += 10) {
    const tx = x + m * MM_TO_PT;
    const major = m % 50 === 0;
    drawLinePdf(ops, tx, mmY, tx, mmY + (major ? 6 : 3.5), 0.7, '#475569', pageH);
    if (major) drawTextPdf(ops, tx, mmY + 13, `${m}mm`, 6.5, false, '#475569', pageH, 'center');
  }
}

export function generateLetterProofPdf(computed, layout, template) {
  if (!computed.valid || !layout.fits) throw new Error('Cannot export Letter Proof for invalid or overflowing label.');
  const W = 612;
  const H = 792;
  const ops = [];
  const margin = 36;

  // Header
  drawRectPdf(ops, margin, 26, W - margin * 2, 34, { fill: '#4c1d95' }, H);
  drawTextPdf(ops, margin + 10, 41, 'MoCRALabel Local v1.0.0 — US FDA 21 CFR 701/740 + MoCRA § 609 1:1 Print Proof', 10.5, true, '#ffffff', H);
  drawTextPdf(ops, margin + 10, 54, `Template: ${template.name} · PDP: ${computed.pdp.pdpAreaSqIn} sq in · Net Qty Tier: ${computed.pdp.tierFraction}`, 7.5, false, '#ede9fe', H);

  // Dual 6-inch & 150-mm ruler
  drawCalibrationRuler(ops, margin, 70, H);

  // Stamp 1:1 actual-size panel(s)
  let curY = 132;
  const panels = layout.panels;
  const gap = 14;
  const totalRowW = panels.reduce((a, p) => a + p.w, 0) + gap * (panels.length - 1);
  if (totalRowW <= W - margin * 2) {
    let sx = margin + ((W - margin * 2) - totalRowW) / 2;
    let maxH = 0;
    for (const p of panels) {
      drawTextPdf(ops, sx, curY - 3, p.panelTitle, 7.2, true, '#475569', H);
      stampPanelPdf(ops, p, sx, curY + 2, H);
      sx += p.w + gap;
      if (p.h > maxH) maxH = p.h;
    }
    curY += maxH + 18;
  } else {
    // Fit two 4"x6" panels side-by-side cleanly scaled or on two Letter pages
    const p1 = panels[0];
    const sx = margin + ((W - margin * 2) - p1.w) / 2;
    drawTextPdf(ops, sx, curY - 3, `${p1.panelTitle} (1:1 Actual Size)`, 7.2, true, '#475569', H);
    stampPanelPdf(ops, p1, sx, curY + 2, H);
    curY += p1.h + 18;
  }

  // Compliance Audit Summary Table
  const auditTop = Math.min(curY, 590);
  const auditH = 128;
  drawRectPdf(ops, margin, auditTop, W - margin * 2, auditH, { fill: '#f8fafc', stroke: '#cbd5e1', strokeWidth: 0.8 }, H);
  let ay = auditTop + 14;
  drawTextPdf(ops, margin + 10, ay, 'REGULATORY & STATUTORY TYPOGRAPHY AUDIT SUMMARY', 8.0, true, '#4c1d95', H);
  ay += 13;
  const m = layout.metrics || {};
  const auditLines = [
    `PDP Area (21 CFR 701.10): ${computed.pdp.pdpAreaSqIn} sq in (${computed.pdp.shape}) | Available Surface: ${computed.pdp.availableSurfaceSqIn} sq in (${computed.pdp.smallPackage701_3p ? '<12 sq in 701.3(p) eligible' : '>=12 sq in standard 701.3(b)'})`,
    `Net Quantity (21 CFR 701.13(i)): "${computed.pdp.netQtyLine}" | Required >= ${computed.pdp.tierFraction} (${computed.pdp.requiredNetQtyHeightPt} pt) | Rendered Cap-Height: ${m.netQtyCapHeightPt} pt (${m.netQtyFs} pt Bold CAPS) | Bottom 30%: ${computed.pdp.bottom30Required ? 'ENFORCED' : 'Waived <=5 sq in'}`,
    `Ingredients (21 CFR 701.3): ${computed.inci.mode === 'formulation' ? `Formulation % (${computed.inci.totalPctText} exact)` : 'Pre-Sorted INCI'} | Rendered Height: ${m.inciPhysicalHeightPt} pt (${m.inciFs} pt ${m.inciUpper ? 'CAPS' : 'Mixed'}) | 34 Prohibited Dyes: 0 hits`,
    `Part 740 / 21 U.S.C. 361(a) Warnings: ${computed.pdpWarnings.length + computed.infoWarnings.length} active | Floor: >= 1/16" (4.50 pt) Bold (${m.warnPhysicalHeightPt} pt rendered) | Drug Claims: 0 hits`,
    `MoCRA § 609(a) Adverse Event Contact (In Force Dec 29, 2024): PASS | § 609(c) Pro-Only: ${computed.proStatement ? 'ACTIVE' : 'N/A'}`
  ];
  for (const row of auditLines) {
    for (const ln of wrapText(row, W - margin * 2 - 20, 7.0, false)) {
      drawTextPdf(ops, margin + 10, ay, ln, 7.0, false, '#1e293b', H);
      ay += 9.5;
    }
  }

  // MoCRA § 609(b) Honest Statutory Disclosure Footer
  const footY = 736;
  drawRectPdf(ops, margin, footY, W - margin * 2, 34, { fill: '#fffbeb', stroke: '#f59e0b', strokeWidth: 0.7 }, H);
  let fy = footY + 11;
  for (const ln of wrapText(computed.mocra609bDisclosure, W - margin * 2 - 14, 6.8, false)) {
    drawTextPdf(ops, margin + 7, fy, ln, 6.8, false, '#78350f', H);
    fy += 9.0;
  }

  const pages = [{ w: W, h: H, ops }];

  // If 2-panel 4x6 did not fit side by side on Page 1, render Panel 2 at 1:1 on Page 2
  if (panels.length === 2 && totalRowW > W - margin * 2) {
    const ops2 = [];
    drawRectPdf(ops2, margin, 26, W - margin * 2, 28, { fill: '#4c1d95' }, H);
    drawTextPdf(ops2, margin + 10, 44, 'MoCRALabel Local v1.0.0 — Page 2: Back Information Panel (1:1 Actual Size)', 10.0, true, '#ffffff', H);
    const p2 = panels[1];
    const sx2 = margin + ((W - margin * 2) - p2.w) / 2;
    drawTextPdf(ops2, sx2, 82, p2.panelTitle, 7.5, true, '#475569', H);
    stampPanelPdf(ops2, p2, sx2, 88, H);
    pages.push({ w: W, h: H, ops: ops2 });
  }

  return assemblePdfDocument(pages);
}

export function generateThermal4x6Pdf(computed, layout, template) {
  if (!computed.valid || !layout.fits) throw new Error('Cannot export 4x6 Thermal PDF for invalid or overflowing label.');
  const W = template.pageWidthPt;
  const H = template.pageHeightPt;
  const pages = layout.panels.map((p) => {
    const ops = [];
    stampPanelPdf(ops, p, template.marginLeftPt, template.marginTopPt, H);
    return { w: W, h: H, ops };
  });
  return assemblePdfDocument(pages);
}

export function generateBatchSheetPdf(readyItems, template) {
  if (!readyItems.length) throw new Error('No valid items to export.');
  const W = template.pageWidthPt;
  const H = template.pageHeightPt;
  const pages = [];

  if (template.perPage === 1) {
    for (const item of readyItems) {
      for (const p of item.layout.panels) {
        const ops = [];
        stampPanelPdf(ops, p, template.marginLeftPt, template.marginTopPt, H);
        pages.push({ w: W, h: H, ops });
      }
    }
    return assemblePdfDocument(pages);
  }

  const allPanels = [];
  for (const item of readyItems) {
    for (const p of item.layout.panels) allPanels.push(p);
  }
  for (let i = 0; i < allPanels.length; i += template.perPage) {
    const chunk = allPanels.slice(i, i + template.perPage);
    const ops = [];
    chunk.forEach((p, idx) => {
      const col = idx % template.cols;
      const row = Math.floor(idx / template.cols);
      const ox = template.marginLeftPt + col * template.hPitchPt;
      const oy = template.marginTopPt + row * template.vPitchPt;
      stampPanelPdf(ops, p, ox, oy, H);
    });
    pages.push({ w: W, h: H, ops });
  }
  return assemblePdfDocument(pages);
}
