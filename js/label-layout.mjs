// Master Prepress Layout Solver: strict statutory cap-height/x-height floors, auto Two-Panel 4x6, zero silent shrink
import { buildPdpPanel, buildInfoPanel } from './layout-panels.mjs';

function buildCandidateConfigs(computed, template, isTwoPanel) {
  const smallPkg = computed.pdp.smallPackage701_3p;
  const isMini = template.id === 'avery-22806';
  const configs = [];

  // Tier 1: Mixed-case statutory >= 1/16" (8.7pt mixed -> 4.55pt xHeight > 4.50pt)
  configs.push({
    tier: 'spacious-mixed',
    pad: isMini ? 5 : 8,
    tagFs: 6.5,
    brandMaxFs: isTwoPanel ? 12 : isMini ? 7.5 : 9.5,
    brandMinFs: isMini ? 6.5 : 7.0,
    titleMaxFs: isTwoPanel ? 18 : isMini ? 9.5 : 13.5,
    titleMinFs: isMini ? 7.5 : 9.0,
    idMaxFs: isTwoPanel ? 12.5 : isMini ? 7.5 : 10.0,
    idMinFs: isMini ? 6.5 : 7.5,
    subFs: isTwoPanel ? 9.0 : 7.0,
    showSubtitle: !isMini,
    proFs: isTwoPanel ? 8.5 : 6.5,
    inciFs: 8.8,
    inciUpper: false,
    warnFs: 8.8,
    warnUpper: false,
    otherFs: isTwoPanel ? 8.5 : 7.0,
    lineMult: 1.2,
    sectionGap: isTwoPanel ? 6 : 4,
    panelTag: isTwoPanel ? '' : ''
  });

  // Tier 2: Compact Statutory ALL CAPS >= 1/16" (6.6pt ALL CAPS -> 4.74pt capHeight > 4.50pt)
  configs.push({
    tier: 'statutory-caps-16th',
    pad: isMini ? 4.5 : 6.5,
    tagFs: 6.5,
    brandMaxFs: isTwoPanel ? 11 : isMini ? 7.0 : 8.5,
    brandMinFs: 6.5,
    titleMaxFs: isTwoPanel ? 16 : isMini ? 8.5 : 11.5,
    titleMinFs: isMini ? 7.0 : 8.0,
    idMaxFs: isTwoPanel ? 11 : isMini ? 7.0 : 8.8,
    idMinFs: 6.5,
    subFs: 6.5,
    showSubtitle: isTwoPanel,
    proFs: 6.5,
    inciFs: 6.6,
    inciUpper: true,
    warnFs: 6.6,
    warnUpper: true,
    otherFs: 6.5,
    lineMult: 1.15,
    sectionGap: 3.5
  });

  // Tier 3 (Small-Package <12 sq in ONLY per 21 CFR 701.3(p)): INCI down to 4.6pt (xHeight 2.41pt > 2.25pt = 1/32"),
  // while Part 740 Warnings STAY >= 6.5pt ALL CAPS Bold (capHeight 4.67pt > 4.50pt = 1/16" per 740.2(a))!
  if (smallPkg) {
    configs.push({
      tier: 'small-pkg-701-3p',
      pad: isMini ? 4 : 5.5,
      tagFs: 6.5,
      brandMaxFs: isMini ? 6.8 : 8.0,
      brandMinFs: 6.5,
      titleMaxFs: isMini ? 8.0 : 10.5,
      titleMinFs: 7.0,
      idMaxFs: isMini ? 6.8 : 8.2,
      idMinFs: 6.5,
      subFs: 6.5,
      showSubtitle: false,
      proFs: 6.5,
      inciFs: 4.6,
      inciUpper: false,
      warnFs: 6.6,
      warnUpper: true,
      otherFs: 4.8,
      lineMult: 1.14,
      sectionGap: 3
    });
  }

  return configs;
}

function trySingleDie(computed, template) {
  const W = template.labelWidthPt;
  const H = template.labelHeightPt;
  const isSide = template.layoutOrientation === 'side-by-side';
  const configs = buildCandidateConfigs(computed, template, false);

  let bestOverflow = Infinity;
  for (const cfg of configs) {
    const pdpBox = isSide
      ? { x: 0, y: 0, w: Math.round(W * 0.39), h: H }
      : { x: 0, y: 0, w: W, h: Math.round(H * (template.id === 'avery-22806' ? 0.42 : 0.38)) };
    const infoBox = isSide
      ? { x: pdpBox.w, y: 0, w: W - pdpBox.w, h: H }
      : { x: 0, y: pdpBox.h, w: W, h: H - pdpBox.h };

    const pdpRes = buildPdpPanel(computed, pdpBox, cfg);
    const infoRes = buildInfoPanel(computed, infoBox, cfg);
    const divider = isSide
      ? { x1: pdpBox.w, y1: 4, x2: pdpBox.w, y2: H - 4, width: 0.75, color: '#94a3b8' }
      : { x1: 4, y1: pdpBox.h, x2: W - 4, y2: pdpBox.h, width: 0.75, color: '#94a3b8' };

    const totalOv = Number((pdpRes.overflowPt + infoRes.overflowPt).toFixed(2));
    if (totalOv < bestOverflow) bestOverflow = totalOv;

    if (pdpRes.fits && infoRes.fits) {
      return {
        fits: true,
        mode: isSide ? 'single-side-by-side' : 'single-stacked',
        tier: cfg.tier,
        overflowPt: 0,
        panels: [{
          panelTitle: 'Front PDP + Information Panel',
          w: W,
          h: H,
          items: [...pdpRes.items, ...infoRes.items],
          rects: [...pdpRes.rects, ...infoRes.rects],
          lines: [...pdpRes.lines, divider, ...infoRes.lines]
        }],
        metrics: { ...pdpRes.metrics, ...infoRes.metrics }
      };
    }
  }
  return { fits: false, mode: 'overflow', overflowPt: bestOverflow, panels: [], metrics: null };
}

function tryTwoPanelThermal(computed, template) {
  const W = template.labelWidthPt;
  const H = template.labelHeightPt;
  const configs = buildCandidateConfigs(computed, template, true);
  let bestOverflow = Infinity;

  for (const cfg of configs) {
    const pdpRes = buildPdpPanel(computed, { x: 0, y: 0, w: W, h: H }, { ...cfg, panelTag: 'PANEL 1 OF 2 · PRINCIPAL DISPLAY PANEL (PDP)' });
    const infoRes = buildInfoPanel(computed, { x: 0, y: 0, w: W, h: H }, { ...cfg, panelTag: 'PANEL 2 OF 2 · INFORMATION PANEL (21 CFR 701 / 740 / MoCRA)' });
    const totalOv = Number((pdpRes.overflowPt + infoRes.overflowPt).toFixed(2));
    if (totalOv < bestOverflow) bestOverflow = totalOv;

    if (pdpRes.fits && infoRes.fits) {
      return {
        fits: true,
        mode: 'two-panel-thermal',
        tier: cfg.tier,
        overflowPt: 0,
        panels: [
          { panelTitle: 'Panel 1 — Front Principal Display Panel (PDP)', w: W, h: H, items: pdpRes.items, rects: pdpRes.rects, lines: pdpRes.lines },
          { panelTitle: 'Panel 2 — Back Information Panel', w: W, h: H, items: infoRes.items, rects: infoRes.rects, lines: infoRes.lines }
        ],
        metrics: { ...pdpRes.metrics, ...infoRes.metrics }
      };
    }
  }
  return { fits: false, mode: 'overflow', overflowPt: bestOverflow, panels: [], metrics: null };
}

export function layoutForTemplate(computed, template, allTemplates = []) {
  // Thermal 4x6 prefers spacious Two-Panel Front PDP + Back Info when PDP > 5 sq in or has Part 740 warnings, else single stacked
  let res;
  if (template.supportsAutoSplit) {
    const preferSplit = computed.pdp.pdpAreaSqIn > 5 || computed.infoWarnings.length > 0 || computed.proStatement;
    res = preferSplit ? tryTwoPanelThermal(computed, template) : trySingleDie(computed, template);
    if (!res.fits && !preferSplit) res = tryTwoPanelThermal(computed, template);
  } else {
    res = trySingleDie(computed, template);
  }

  const recommendedTemplates = [];
  if (!res.fits && Array.isArray(allTemplates)) {
    for (const cand of allTemplates) {
      if (cand.id === template.id) continue;
      const test = cand.supportsAutoSplit ? tryTwoPanelThermal(computed, cand) : trySingleDie(computed, cand);
      if (test.fits) recommendedTemplates.push({ id: cand.id, name: cand.shortName });
    }
  }

  return {
    ...res,
    templateId: template.id,
    recommendedTemplates
  };
}
