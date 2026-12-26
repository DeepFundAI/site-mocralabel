// Pure client-side export & strict whitelist JSON import helpers (zero network calls, zero silent truncation)
import { createBlankState, FIELD_LIMITS, VALID_COMPANY_ROLES, VALID_PROP_EXEMPTIONS } from './mocra-engine.mjs';
import { VALID_PDP_SHAPES, VALID_PRODUCT_FORMS } from './net-qty-engine.mjs';

export function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadSvgFile(svgString, filename) {
  triggerBlobDownload(new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' }), filename);
}
export function downloadPdfBytes(pdfBytes, filename) {
  triggerBlobDownload(new Blob([pdfBytes], { type: 'application/pdf' }), filename);
}
export function downloadCsvText(csvString, filename) {
  triggerBlobDownload(new Blob([csvString], { type: 'text/csv;charset=utf-8' }), filename);
}
export function downloadJsonFile(dataObj, filename) {
  triggerBlobDownload(new Blob([JSON.stringify(dataObj, null, 2) + '\n'], { type: 'application/json;charset=utf-8' }), filename);
}

export function downloadPng300Dpi(svgString, widthPt, heightPt, filename) {
  return new Promise((resolve, reject) => {
    const pxPerPt = 300 / 72;
    const targetW = Math.max(480, Math.round(widthPt * pxPerPt));
    const targetH = Math.max(300, Math.round(heightPt * pxPerPt));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, 0, 0, targetW, targetH);
      canvas.toBlob((blob) => {
        if (!blob) return reject(new Error('PNG_ENCODE_FAILED'));
        triggerBlobDownload(blob, filename);
        resolve({ width: targetW, height: targetH, dpi: 300 });
      }, 'image/png');
    };
    img.onerror = () => reject(new Error('SVG_IMAGE_DECODE_FAILED'));
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgString);
  });
}

export function sanitizeFilename(name, fallback = 'mocralabel') {
  const cleaned = String(name || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const parts = cleaned.split('-').filter(Boolean);
  let out = '';
  for (const p of parts) {
    if (out.length + p.length + 1 > 44) break;
    out = out ? `${out}-${p}` : p;
  }
  return out || fallback;
}

function isPlainObject(v) { return Boolean(v) && typeof v === 'object' && !Array.isArray(v); }

function checkStr(val, fieldName, maxLen) {
  if (val !== undefined && typeof val !== 'string') throw new Error(`Import rejected: ${fieldName} must be a string.`);
  const s = (val || '').trim();
  if (s.length > maxLen) throw new Error(`Import rejected: ${fieldName} exceeds ${maxLen} characters (got ${s.length}).`);
  return s;
}

export function parseImportedMocraJson(text, templatesDict) {
  if (typeof text !== 'string' || text.length > 200000) {
    throw new Error('File exceeds 200 KB limit or is invalid. Current label preserved.');
  }
  let obj;
  try { obj = JSON.parse(text); } catch { throw new Error('Malformed JSON syntax. Current label preserved.'); }
  if (!isPlainObject(obj) || obj.format !== 'mocralabel-local-v1' || !isPlainObject(obj.state)) {
    throw new Error('Unrecognized file format. Import a JSON backup exported by MoCRALabel Local.');
  }
  const s = obj.state;
  const blank = createBlankState();
  const validTemplates = new Set(templatesDict.templates.map((t) => t.id));
  const templateId = s.templateId === undefined ? 'letter-4up' : s.templateId;
  if (!validTemplates.has(templateId)) throw new Error('Import rejected: invalid templateId.');
  const pdpShape = s.pdpShape === undefined ? 'rectangular' : s.pdpShape;
  if (!VALID_PDP_SHAPES.includes(pdpShape)) throw new Error('Import rejected: invalid pdpShape.');
  const productForm = s.productForm === undefined ? 'liquid' : s.productForm;
  if (!VALID_PRODUCT_FORMS.includes(productForm)) throw new Error('Import rejected: invalid productForm.');
  const companyRole = s.companyRole === undefined ? 'distributed_by' : s.companyRole;
  if (!VALID_COMPANY_ROLES.includes(companyRole)) throw new Error('Import rejected: invalid companyRole.');
  const warn740_11bExemption = s.warn740_11bExemption === undefined ? 'none' : s.warn740_11bExemption;
  if (!VALID_PROP_EXEMPTIONS.includes(warn740_11bExemption)) throw new Error('Import rejected: invalid 740.11(b)(2) exemption.');
  if (s.inciMode !== undefined && !['formulation', 'presorted'].includes(s.inciMode)) {
    throw new Error('Import rejected: invalid inciMode.');
  }
  if (s.formulaIngredients !== undefined && (!Array.isArray(s.formulaIngredients) || s.formulaIngredients.length > 60)) {
    throw new Error('Import rejected: formulaIngredients must be an array (max 60).');
  }
  const formulaIngredients = (s.formulaIngredients || []).map((r, idx) => {
    if (!isPlainObject(r)) throw new Error(`Import rejected: formulaIngredients[${idx}] invalid.`);
    return {
      name: checkStr(r.name, `formulaIngredients[${idx}].name`, FIELD_LIMITS.ingredientName),
      pct: String(r.pct ?? '').trim(),
      isColorAdditive: Boolean(r.isColorAdditive)
    };
  });

  return {
    format: obj.format,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : '',
    state: {
      ...blank,
      brandName: checkStr(s.brandName, 'brandName', FIELD_LIMITS.brandName),
      productName: checkStr(s.productName, 'productName', FIELD_LIMITS.productName),
      identityStatement: checkStr(s.identityStatement, 'identityStatement', FIELD_LIMITS.identityStatement),
      subtitle: checkStr(s.subtitle, 'subtitle', FIELD_LIMITS.subtitle),
      templateId, pdpShape, productForm, companyRole, warn740_11bExemption,
      pdpHeightIn: String(s.pdpHeightIn ?? blank.pdpHeightIn).trim(),
      pdpWidthIn: String(s.pdpWidthIn ?? blank.pdpWidthIn).trim(),
      pdpDiameterIn: String(s.pdpDiameterIn ?? blank.pdpDiameterIn).trim(),
      availableSurfaceSqIn: String(s.availableSurfaceSqIn ?? '').trim(),
      blownEmbossed: Boolean(s.blownEmbossed),
      netQtyValue: String(s.netQtyValue ?? blank.netQtyValue).trim(),
      netQtyOverrideText: checkStr(s.netQtyOverrideText, 'netQtyOverrideText', FIELD_LIMITS.netQtyOverrideText),
      inciMode: s.inciMode || 'formulation',
      formulaIngredients,
      presortedInci: checkStr(s.presortedInci, 'presortedInci', FIELD_LIMITS.presortedInci),
      mayContainColors: checkStr(s.mayContainColors, 'mayContainColors', FIELD_LIMITS.mayContainColors),
      enableEuAllergenCheck: Boolean(s.enableEuAllergenCheck),
      directions: checkStr(s.directions, 'directions', FIELD_LIMITS.directions),
      marketingClaims: checkStr(s.marketingClaims, 'marketingClaims', FIELD_LIMITS.marketingClaims),
      professionalUseOnly: Boolean(s.professionalUseOnly),
      warn740_10: Boolean(s.warn740_10), warn740_11a: Boolean(s.warn740_11a),
      warn740_11aChildren: Boolean(s.warn740_11aChildren), warn740_11aGlass: Boolean(s.warn740_11aGlass),
      warn740_11aNonSpray: Boolean(s.warn740_11aNonSpray), warn740_11b: Boolean(s.warn740_11b),
      warn740_12: Boolean(s.warn740_12), warn740_12LiquefiedPropellant: s.warn740_12LiquefiedPropellant !== false,
      warn740_17: Boolean(s.warn740_17), warn740_17AdultOnly: Boolean(s.warn740_17AdultOnly),
      warn740_17Children: Boolean(s.warn740_17Children), warn740_19: Boolean(s.warn740_19),
      warn361aCoalTar: Boolean(s.warn361aCoalTar),
      companyName: checkStr(s.companyName, 'companyName', FIELD_LIMITS.companyName),
      streetAddress: checkStr(s.streetAddress, 'streetAddress', FIELD_LIMITS.streetAddress),
      directoryListedOmitStreet: Boolean(s.directoryListedOmitStreet),
      city: checkStr(s.city, 'city', FIELD_LIMITS.city),
      stateCode: checkStr(s.stateCode, 'stateCode', FIELD_LIMITS.stateCode),
      zipCode: checkStr(s.zipCode, 'zipCode', FIELD_LIMITS.zipCode),
      country: checkStr(s.country || 'US', 'country', 40),
      useBusinessUsAddressForAe: s.useBusinessUsAddressForAe !== false,
      aeContactAddress: checkStr(s.aeContactAddress, 'aeContactAddress', FIELD_LIMITS.aeContactAddress),
      aeContactPhone: checkStr(s.aeContactPhone, 'aeContactPhone', FIELD_LIMITS.aeContactPhone),
      aeContactElectronic: checkStr(s.aeContactElectronic, 'aeContactElectronic', FIELD_LIMITS.aeContactElectronic)
    }
  };
}
