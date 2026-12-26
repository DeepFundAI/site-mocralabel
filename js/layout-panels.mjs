// Panel geometry builders enforcing 21 CFR 701.13(f)/(h)/(i), 701.3(b)/(p), and 740.2(a) statutory font floors
import { wrapText, fitSingleLineFs, HELVETICA_CAP_RATIO, HELVETICA_X_RATIO } from './text-metrics.mjs';

export function buildPdpPanel(computed, box, cfg) {
  const { x, y, w, h } = box;
  const pad = cfg.pad;
  const innerW = w - pad * 2;
  const items = [];
  const rects = [];
  const lines = [];

  // 1. Net Quantity (21 CFR 701.13(h)(2),(i)) — ALWAYS ALL CAPS BOLD >= requiredNetQtyFs
  const netFs = Math.max(computed.pdp.requiredNetQtyFs, cfg.netQtyPrefFs || computed.pdp.requiredNetQtyFs);
  const netLines = wrapText(computed.pdp.netQtyLine, innerW, netFs, true);
  const netLineH = netFs * 1.18;
  const netBlockH = netLines.length * netLineH;
  const clearanceAbove = computed.pdp.requiredNetQtyHeightPt;
  const bottomZoneTop = y + h * 0.70;
  const netTopY = Math.max(bottomZoneTop + 2, y + h - pad - netBlockH);
  const pdpContentLimitY = netTopY - clearanceAbove;

  // Verify net quantity stays inside bottom 30% zone (when PDP > 5 sq in) and fits inside panel
  const netFitsBottom30 = !computed.pdp.bottom30Required || (netTopY >= bottomZoneTop - 0.5);
  const netFitsBottom = (netTopY + netBlockH) <= (y + h - pad + 0.5);

  let curY = y + pad;
  if (cfg.panelTag) {
    items.push({ x: x + pad, y: curY + cfg.tagFs, text: cfg.panelTag, fs: cfg.tagFs, bold: true, color: '#475569', align: 'left', role: 'panel_tag', casing: 'upper' });
    curY += cfg.tagFs * 1.3 + 2;
  }

  if (computed.brandName) {
    const bFs = fitSingleLineFs(computed.brandName.toUpperCase(), innerW, cfg.brandMaxFs, cfg.brandMinFs, true);
    const bLines = wrapText(computed.brandName.toUpperCase(), innerW, bFs, true);
    for (const ln of bLines) {
      items.push({ x: x + w / 2, y: curY + bFs, text: ln, fs: bFs, bold: true, color: '#4c1d95', align: 'center', role: 'brand', casing: 'upper' });
      curY += bFs * 1.22;
    }
    curY += 2;
  }

  const tFs = fitSingleLineFs(computed.productName, innerW, cfg.titleMaxFs, cfg.titleMinFs, true);
  for (const ln of wrapText(computed.productName, innerW, tFs, true)) {
    items.push({ x: x + w / 2, y: curY + tFs, text: ln, fs: tFs, bold: true, color: '#0f172a', align: 'center', role: 'title', casing: 'mixed' });
    curY += tFs * 1.2;
  }
  curY += 3;

  // 21 CFR 701.11 Bold Statement of Identity
  const idFs = fitSingleLineFs(computed.identityStatement, innerW, cfg.idMaxFs, cfg.idMinFs, true);
  for (const ln of wrapText(computed.identityStatement, innerW, idFs, true)) {
    items.push({ x: x + w / 2, y: curY + idFs, text: ln, fs: idFs, bold: true, color: '#1e293b', align: 'center', role: 'identity', casing: 'mixed' });
    curY += idFs * 1.22;
  }

  if (computed.subtitle && cfg.showSubtitle) {
    curY += 2;
    const sFs = cfg.subFs;
    for (const ln of wrapText(computed.subtitle, innerW, sFs, false, true)) {
      items.push({ x: x + w / 2, y: curY + sFs, text: ln, fs: sFs, bold: false, italic: true, color: '#475569', align: 'center', role: 'subtitle', casing: 'mixed' });
      curY += sFs * 1.22;
    }
  }

  // MoCRA § 609(c) Licensed Professional-Use Statement (prominent on PDP)
  if (computed.proStatement) {
    curY += 4;
    const proFs = cfg.proFs;
    const pLines = wrapText(computed.proStatement.toUpperCase(), innerW - 8, proFs, true);
    const boxH = pLines.length * proFs * 1.22 + 6;
    rects.push({ x: x + pad, y: curY, w: innerW, h: boxH, fill: '#f5f3ff', stroke: '#4c1d95', strokeWidth: 0.9 });
    let py = curY + 3;
    for (const ln of pLines) {
      items.push({ x: x + w / 2, y: py + proFs, text: ln, fs: proFs, bold: true, color: '#4c1d95', align: 'center', role: 'pro_use', casing: 'upper' });
      py += proFs * 1.22;
    }
    curY += boxH + 2;
  }

  // 21 CFR 740.10 PDP Unsubstantiated Safety Warning (ALWAYS >= 1/16" bold!)
  for (const pw of computed.pdpWarnings) {
    curY += 4;
    const wText = cfg.warnUpper ? pw.text.toUpperCase() : pw.text;
    const wLines = wrapText(wText, innerW - 8, cfg.warnFs, true);
    const boxH = wLines.length * cfg.warnFs * 1.2 + 6;
    rects.push({ x: x + pad, y: curY, w: innerW, h: boxH, fill: '#ffffff', stroke: '#0f172a', strokeWidth: 1.1 });
    let wy = curY + 3;
    for (const ln of wLines) {
      items.push({ x: x + pad + 4, y: wy + cfg.warnFs, text: ln, fs: cfg.warnFs, bold: true, color: '#0f172a', align: 'left', role: 'pdp_warning', casing: cfg.warnUpper ? 'upper' : 'mixed' });
      wy += cfg.warnFs * 1.2;
    }
    curY += boxH + 2;
  }

  // Place Net Quantity in bottom 30% zone
  if (computed.pdp.bottom30Required) {
    lines.push({ x1: x + pad, y1: netTopY - Math.min(clearanceAbove * 0.4, 4), x2: x + w - pad, y2: netTopY - Math.min(clearanceAbove * 0.4, 4), width: 0.4, color: '#cbd5e1' });
  }
  let ny = netTopY;
  for (const ln of netLines) {
    items.push({ x: x + w / 2, y: ny + netFs * 0.92, text: ln, fs: netFs, bold: true, color: '#0f172a', align: 'center', role: 'net_qty', casing: 'upper' });
    ny += netLineH;
  }

  const overflowPt = Math.max(0, curY - pdpContentLimitY, (netTopY + netBlockH) - (y + h - pad));
  const fits = overflowPt <= 0.2 && netFitsBottom30 && netFitsBottom;
  return {
    fits,
    overflowPt: Number(overflowPt.toFixed(2)),
    items,
    rects,
    lines,
    metrics: {
      netQtyFs: netFs,
      netQtyCapHeightPt: Number((netFs * HELVETICA_CAP_RATIO).toFixed(2)),
      bottom30Compliant: netFitsBottom30,
      netTopRatio: Number(((netTopY - y) / h).toFixed(3))
    }
  };
}

export function buildInfoPanel(computed, box, cfg) {
  const { x, y, w, h } = box;
  const pad = cfg.pad;
  const innerW = w - pad * 2;
  const items = [];
  const rects = [];
  const lines = [];
  let curY = y + pad;

  if (cfg.panelTag) {
    items.push({ x: x + pad, y: curY + cfg.tagFs, text: cfg.panelTag, fs: cfg.tagFs, bold: true, color: '#475569', align: 'left', role: 'panel_tag', casing: 'upper' });
    curY += cfg.tagFs * 1.3 + 2;
  }

  // 1. Ingredients (21 CFR 701.3(b) >= 1/16" or 701.3(p) >= 1/32" if <12 sq in)
  const inciText = cfg.inciUpper ? computed.inci.ingredientsLine.toUpperCase() : computed.inci.ingredientsLine;
  for (const ln of wrapText(inciText, innerW, cfg.inciFs, false)) {
    items.push({ x: x + pad, y: curY + cfg.inciFs, text: ln, fs: cfg.inciFs, bold: false, color: '#0f172a', align: 'left', role: 'inci', casing: cfg.inciUpper ? 'upper' : 'mixed' });
    curY += cfg.inciFs * cfg.lineMult;
  }
  if (computed.inci.mayContainLine) {
    curY += 2;
    const mcText = cfg.inciUpper ? computed.inci.mayContainLine.toUpperCase() : computed.inci.mayContainLine;
    for (const ln of wrapText(mcText, innerW, cfg.inciFs, false)) {
      items.push({ x: x + pad, y: curY + cfg.inciFs, text: ln, fs: cfg.inciFs, bold: false, color: '#0f172a', align: 'left', role: 'may_contain', casing: cfg.inciUpper ? 'upper' : 'mixed' });
      curY += cfg.inciFs * cfg.lineMult;
    }
  }

  // 2. Part 740 / 21 U.S.C. 361(a) Verbatim Warnings (21 CFR 740.2(a): ALWAYS Bold >= 1/16" NEVER 1/32")
  for (const iw of computed.infoWarnings) {
    curY += cfg.sectionGap;
    const wText = cfg.warnUpper ? iw.text.toUpperCase() : iw.text;
    const wLines = wrapText(wText, innerW - 8, cfg.warnFs, true);
    const boxH = wLines.length * (cfg.warnFs * 1.18) + 6;
    rects.push({ x: x + pad, y: curY, w: innerW, h: boxH, fill: '#ffffff', stroke: '#0f172a', strokeWidth: 1.1 });
    let wy = curY + 3;
    for (const ln of wLines) {
      items.push({ x: x + pad + 4, y: wy + cfg.warnFs, text: ln, fs: cfg.warnFs, bold: true, color: '#0f172a', align: 'left', role: 'info_warning', casing: cfg.warnUpper ? 'upper' : 'mixed' });
      wy += cfg.warnFs * 1.18;
    }
    curY += boxH;
  }

  // 3. Directions
  if (computed.directions) {
    curY += cfg.sectionGap;
    const dirTxt = `DIRECTIONS: ${computed.directions}`;
    for (const ln of wrapText(dirTxt, innerW, cfg.otherFs, false)) {
      items.push({ x: x + pad, y: curY + cfg.otherFs, text: ln, fs: cfg.otherFs, bold: false, color: '#1e293b', align: 'left', role: 'directions', casing: 'mixed' });
      curY += cfg.otherFs * cfg.lineMult;
    }
  }

  // 4. 21 CFR 701.12 Business Identity & MoCRA § 609(a) Adverse Event Contact
  curY += cfg.sectionGap;
  lines.push({ x1: x + pad, y1: curY, x2: x + w - pad, y2: curY, width: 0.5, color: '#94a3b8' });
  curY += 3;
  const bizCombined = `${computed.bizLine1} · ${computed.bizLine2}`;
  for (const ln of wrapText(bizCombined, innerW, cfg.otherFs, true)) {
    items.push({ x: x + pad, y: curY + cfg.otherFs, text: ln, fs: cfg.otherFs, bold: true, color: '#0f172a', align: 'left', role: 'business', casing: 'mixed' });
    curY += cfg.otherFs * cfg.lineMult;
  }
  curY += 1.5;
  for (const ln of wrapText(computed.aeContactLine, innerW, cfg.otherFs, false)) {
    items.push({ x: x + pad, y: curY + cfg.otherFs, text: ln, fs: cfg.otherFs, bold: false, color: '#334155', align: 'left', role: 'mocra_ae', casing: 'mixed' });
    curY += cfg.otherFs * cfg.lineMult;
  }

  const overflowPt = Math.max(0, curY - (y + h - pad));
  const inciPhysPt = cfg.inciUpper ? cfg.inciFs * HELVETICA_CAP_RATIO : cfg.inciFs * HELVETICA_X_RATIO;
  const warnPhysPt = cfg.warnUpper ? cfg.warnFs * HELVETICA_CAP_RATIO : cfg.warnFs * HELVETICA_X_RATIO;
  return {
    fits: overflowPt <= 0.2,
    overflowPt: Number(overflowPt.toFixed(2)),
    items,
    rects,
    lines,
    metrics: {
      inciFs: cfg.inciFs,
      inciUpper: Boolean(cfg.inciUpper),
      inciPhysicalHeightPt: Number(inciPhysPt.toFixed(2)),
      warnFs: cfg.warnFs,
      warnUpper: Boolean(cfg.warnUpper),
      warnPhysicalHeightPt: Number(warnPhysPt.toFixed(2)),
      otherFs: cfg.otherFs
    }
  };
}
