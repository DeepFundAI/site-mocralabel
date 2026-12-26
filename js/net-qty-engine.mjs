// 21 CFR 701.10 PDP Area, 21 CFR 701.13 Net Quantity & FPLA 15 U.S.C. 1453(a)(2) Dual Metric Engine
import { HELVETICA_CAP_RATIO } from './text-metrics.mjs';

export const VALID_PDP_SHAPES = ['rectangular', 'cylindrical', 'circular_top'];
export const VALID_PRODUCT_FORMS = ['liquid', 'solid_cream'];

const EXAGGERATING_RE = /\b(giant\s+pint|full\s+quart|jumbo\s+ounce|jumbo\s+oz|big\s+pound|super\s+gallon|packed\s+full|heaping|generous\s+oz)\b/i;
const DRAM_RE = /\b(drams?|dr\.)\b/i;
const OVER_DECIMALS_RE = /\b\d+\.\d{3,}\b/;
const BAD_ABBREV_RE = /\b(ozs\.?|lbs\.?|fl\.\s*ozs\.?|gms\.?|grs?\.?|ltrs?\.?|mls\.?)\b/i;

function parsePosNum(raw, label, maxVal = 10000) {
  const s = String(raw ?? '').trim();
  if (!s) return { ok: false, reason: `${label} is required.` };
  if (!/^\d+(?:\.\d+)?$/.test(s)) return { ok: false, reason: `${label} "${s}" must be a positive number.` };
  const n = Number(s);
  if (!Number.isFinite(n) || n <= 0 || n > maxVal) {
    return { ok: false, reason: `${label} must be > 0 and <= ${maxVal}.` };
  }
  return { ok: true, value: n, raw: s };
}

function fmtNum(n, maxDecimals = 2) {
  const fixed = Number(n).toFixed(maxDecimals);
  return fixed.replace(/\.00$/, '').replace(/(\.\d)0$/, '$1');
}

function formatWeightDual(oz) {
  const grams = oz * 28.349523125;
  const metricStr = grams >= 1000 ? `${fmtNum(grams / 1000, 2)} KG` : `${grams >= 10 ? Math.round(grams) : fmtNum(grams, 1)} G`;

  if (oz < 16) {
    return {
      text: `NET WT ${fmtNum(oz, 2)} OZ (${metricStr})`,
      dualParenthetical: false
    };
  }
  if (oz < 64) {
    const wholeLb = Math.floor(oz / 16);
    const remOz = Number((oz - wholeLb * 16).toFixed(2));
    const paren = remOz === 0 ? `${wholeLb} LB` : `${wholeLb} LB ${fmtNum(remOz, 2)} OZ`;
    return {
      text: `NET WT ${fmtNum(oz, 2)} OZ (${paren}) ${metricStr}`,
      dualParenthetical: true
    };
  }
  const wholeLb = Math.floor(oz / 16);
  const remOz = Number((oz - wholeLb * 16).toFixed(2));
  const imperial = remOz === 0 ? `${wholeLb} LB` : `${wholeLb} LB ${fmtNum(remOz, 2)} OZ`;
  return {
    text: `NET WT ${imperial} (${metricStr})`,
    dualParenthetical: false
  };
}

function formatFluidDual(flOz) {
  const ml = flOz * 29.5735295625;
  const metricStr = ml >= 1000 ? `${fmtNum(ml / 1000, 2)} L` : `${ml >= 10 ? Math.round(ml) : fmtNum(ml, 1)} ML`;

  if (flOz < 16) {
    return {
      text: `${fmtNum(flOz, 2)} FL OZ (${metricStr})`,
      dualParenthetical: false
    };
  }
  if (flOz < 32) {
    const rem = Number((flOz - 16).toFixed(2));
    const paren = rem === 0 ? '1 PT' : `1 PT ${fmtNum(rem, 2)} FL OZ`;
    return {
      text: `${fmtNum(flOz, 2)} FL OZ (${paren}) ${metricStr}`,
      dualParenthetical: true
    };
  }
  if (flOz < 128) {
    const qts = Math.floor(flOz / 32);
    const afterQt = Number((flOz - qts * 32).toFixed(2));
    const pts = Math.floor(afterQt / 16);
    const rem = Number((afterQt - pts * 16).toFixed(2));
    const parts = [`${qts} QT`];
    if (pts > 0) parts.push(`${pts} PT`);
    if (rem > 0) parts.push(`${fmtNum(rem, 2)} FL OZ`);
    return {
      text: `${fmtNum(flOz, 2)} FL OZ (${parts.join(' ')}) ${metricStr}`,
      dualParenthetical: true
    };
  }
  const gals = Math.floor(flOz / 128);
  const afterGal = Number((flOz - gals * 128).toFixed(2));
  const qts = Math.floor(afterGal / 32);
  const remAfterQt = Number((afterGal - qts * 32).toFixed(2));
  const pts = Math.floor(remAfterQt / 16);
  const remOz = Number((remAfterQt - pts * 16).toFixed(2));
  const parts = [`${gals} GAL`];
  if (qts > 0) parts.push(`${qts} QT`);
  if (pts > 0) parts.push(`${pts} PT`);
  if (remOz > 0) parts.push(`${fmtNum(remOz, 2)} FL OZ`);
  return {
    text: `${parts.join(' ')} (${metricStr})`,
    dualParenthetical: false
  };
}

export function validateNetQtyText(rawText) {
  const s = String(rawText || '').trim();
  const errs = [];
  if (EXAGGERATING_RE.test(s)) {
    errs.push(`21 CFR § 701.13(f) HARD-BLOCK: Exaggerating net-quantity qualifier detected in "${s}" (e.g., "giant pint", "full quart").`);
  }
  if (DRAM_RE.test(s)) {
    errs.push(`21 CFR § 701.13(j)(1) HARD-BLOCK: Quantities < 1 oz must use fractions/decimals of an ounce — "drams" are prohibited ("${s}").`);
  }
  if (OVER_DECIMALS_RE.test(s)) {
    errs.push(`21 CFR § 701.13(d) HARD-BLOCK: Decimal fractions may not exceed 2 decimal places ("${s}").`);
  }
  if (BAD_ABBREV_RE.test(s)) {
    errs.push(`21 CFR § 701.13(n) HARD-BLOCK: Non-standard unit abbreviation in "${s}". Use strictly wt., fl., oz., lb., pt., qt., gal., mL, L, g, kg.`);
  }
  return errs;
}

export function evaluatePdpAndNetQty(state, rules) {
  const errors = [];
  const warnings = [];
  const shape = state.pdpShape || 'rectangular';
  if (!VALID_PDP_SHAPES.includes(shape)) {
    errors.push(`Invalid PDP shape "${shape}".`);
  }

  let pdpAreaSqIn = 0;
  let defaultAvailSqIn = 0;

  if (shape === 'rectangular') {
    const h = parsePosNum(state.pdpHeightIn, 'PDP Height (in)', 100);
    const w = parsePosNum(state.pdpWidthIn, 'PDP Width (in)', 100);
    if (!h.ok) errors.push(h.reason);
    if (!w.ok) errors.push(w.reason);
    if (h.ok && w.ok) {
      pdpAreaSqIn = h.value * w.value;
      defaultAvailSqIn = pdpAreaSqIn * 2.5;
    }
  } else if (shape === 'cylindrical') {
    const h = parsePosNum(state.pdpHeightIn, 'Container Height (in)', 100);
    const d = parsePosNum(state.pdpDiameterIn, 'Container Diameter (in)', 100);
    if (!h.ok) errors.push(h.reason);
    if (!d.ok) errors.push(d.reason);
    if (h.ok && d.ok) {
      const circumference = Math.PI * d.value;
      pdpAreaSqIn = 0.40 * h.value * circumference;
      defaultAvailSqIn = h.value * circumference;
    }
  } else if (shape === 'circular_top') {
    const d = parsePosNum(state.pdpDiameterIn, 'Circular Top Diameter (in)', 100);
    if (!d.ok) errors.push(d.reason);
    if (d.ok) {
      const r = d.value / 2;
      pdpAreaSqIn = Math.PI * r * r;
      defaultAvailSqIn = pdpAreaSqIn * 2.0;
    }
  }

  let availableSurfaceSqIn = defaultAvailSqIn;
  if (String(state.availableSurfaceSqIn ?? '').trim() !== '') {
    const av = parsePosNum(state.availableSurfaceSqIn, 'Available Labeling Surface (sq in)', 5000);
    if (!av.ok) errors.push(av.reason);
    else availableSurfaceSqIn = av.value;
  }
  if (pdpAreaSqIn > 0 && availableSurfaceSqIn > 0 && availableSurfaceSqIn + 0.05 < pdpAreaSqIn) {
    errors.push(`Available labeling surface (${availableSurfaceSqIn.toFixed(2)} sq in) cannot be smaller than PDP area (${pdpAreaSqIn.toFixed(2)} sq in).`);
  }

  // Tier lookup per 21 CFR 701.13(i)
  const tiers = rules.pdpTypeSizeTiers701_13i || [];
  let tier = tiers[tiers.length - 1] || { minHeightIn: 0.0625, fractionLabel: '1/16 in', minHeightPt: 4.5, bottom30Required: false };
  for (const t of tiers) {
    if (t.maxSqIn === null || pdpAreaSqIn <= t.maxSqIn) {
      tier = t;
      break;
    }
  }
  const embossedBonusPt = state.blownEmbossed ? 4.5 : 0;
  const requiredNetQtyHeightPt = tier.minHeightPt + embossedBonusPt;
  const requiredNetQtyFs = Math.max(6.5, Math.ceil((requiredNetQtyHeightPt / HELVETICA_CAP_RATIO) * 10) / 10 + 0.1);

  // Net quantity formatting & validation
  const form = state.productForm || 'liquid';
  if (!VALID_PRODUCT_FORMS.includes(form)) errors.push(`Invalid product form "${form}".`);

  const qtyParsed = parsePosNum(state.netQtyValue, 'Net Quantity', 10000);
  if (!qtyParsed.ok) {
    errors.push(qtyParsed.reason);
  } else {
    const dec = (qtyParsed.raw.split('.')[1] || '');
    if (dec.length > 2) {
      errors.push(`21 CFR § 701.13(d) HARD-BLOCK: Net quantity "${qtyParsed.raw}" cannot exceed 2 decimal places.`);
    }
  }

  let netQtyLine = '';
  let dualParenthetical = false;
  if (qtyParsed.ok && VALID_PRODUCT_FORMS.includes(form)) {
    const res = form === 'liquid' ? formatFluidDual(qtyParsed.value) : formatWeightDual(qtyParsed.value);
    netQtyLine = res.text;
    dualParenthetical = res.dualParenthetical;
  }

  if (String(state.netQtyOverrideText || '').trim()) {
    const rawOv = String(state.netQtyOverrideText).trim();
    const ovErrs = validateNetQtyText(rawOv);
    errors.push(...ovErrs);
    if (!/\b(mL|ML|ml|L|g|G|kg|KG)\b/.test(rawOv) || !/\b(OZ|FL\s+OZ|LB|PT|QT|GAL)\b/i.test(rawOv)) {
      errors.push(`FPLA 15 U.S.C. § 1453(a)(2) HARD-BLOCK: Custom net quantity "${rawOv}" must declare BOTH inch-pound (oz/fl oz/lb/pt/qt/gal) AND SI metric (g/kg/mL/L).`);
    }
    if (form === 'solid_cream' && !/\bNET\s+WT\.?\b/i.test(rawOv)) {
      errors.push('21 CFR § 701.13(j)(2) HARD-BLOCK: Weight declarations must include "NET WT".');
    }
    netQtyLine = rawOv.toUpperCase();
  }

  const smallPackage701_3p = availableSurfaceSqIn > 0 && availableSurfaceSqIn < 12.0;

  return {
    shape,
    pdpAreaSqIn: Number(pdpAreaSqIn.toFixed(2)),
    availableSurfaceSqIn: Number(availableSurfaceSqIn.toFixed(2)),
    tierFraction: state.blownEmbossed ? `${tier.fractionLabel} + 1/16 in` : tier.fractionLabel,
    requiredNetQtyHeightPt: Number(requiredNetQtyHeightPt.toFixed(2)),
    requiredNetQtyFs: Number(requiredNetQtyFs.toFixed(2)),
    bottom30Required: pdpAreaSqIn > 5.0,
    smallPackage701_3p,
    netQtyOz: qtyParsed.ok ? qtyParsed.value : 0,
    netQtyLine,
    dualParenthetical,
    errors,
    warnings
  };
}
