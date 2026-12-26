// Core US FDA 21 CFR Part 701 / Part 740 + MoCRA § 609 (21 U.S.C. § 364e) Compliance Engine
import { findNonWinAnsiChars } from './winansi.mjs';
import { evaluateInci } from './inci-engine.mjs';
import { evaluatePdpAndNetQty } from './net-qty-engine.mjs';
import { scanCosmeticClaims } from './claims-scanner.mjs';

export const FIELD_LIMITS = {
  brandName: 80,
  productName: 100,
  identityStatement: 80,
  subtitle: 120,
  ingredientName: 100,
  presortedInci: 1800,
  mayContainColors: 300,
  directions: 420,
  marketingClaims: 260,
  companyName: 100,
  streetAddress: 120,
  city: 60,
  stateCode: 30,
  zipCode: 16,
  aeContactAddress: 140,
  aeContactPhone: 30,
  aeContactElectronic: 120,
  netQtyOverrideText: 60
};

export const VALID_COMPANY_ROLES = ['manufacturer', 'manufactured_for', 'distributed_by'];
export const VALID_PROP_EXEMPTIONS = ['none', 'foam_under_10pct', 'barrier_container', 'metered_under_2oz', 'under_half_oz'];

export function createBlankState() {
  return {
    brandName: '',
    productName: '',
    identityStatement: '',
    subtitle: '',
    templateId: 'letter-4up',
    pdpShape: 'rectangular',
    pdpHeightIn: '3.0',
    pdpWidthIn: '2.5',
    pdpDiameterIn: '1.25',
    availableSurfaceSqIn: '',
    blownEmbossed: false,
    productForm: 'liquid',
    netQtyValue: '1',
    netQtyOverrideText: '',
    inciMode: 'formulation',
    formulaIngredients: [],
    presortedInci: '',
    mayContainColors: '',
    enableEuAllergenCheck: false,
    directions: '',
    marketingClaims: '',
    professionalUseOnly: false,
    // Part 740 + 21 USC 361(a) warning flags
    warn740_10: false,
    warn740_11a: false,
    warn740_11aChildren: false,
    warn740_11aGlass: false,
    warn740_11aNonSpray: false,
    warn740_11b: false,
    warn740_11bExemption: 'none',
    warn740_12: false,
    warn740_12LiquefiedPropellant: true,
    warn740_17: false,
    warn740_17AdultOnly: false,
    warn740_17Children: false,
    warn740_19: false,
    warn361aCoalTar: false,
    // 701.12 Business Identity
    companyRole: 'distributed_by',
    companyName: '',
    streetAddress: '',
    directoryListedOmitStreet: false,
    city: '',
    stateCode: '',
    zipCode: '',
    country: 'US',
    // MoCRA 609(a) Adverse Event Contact
    useBusinessUsAddressForAe: true,
    aeContactAddress: '',
    aeContactPhone: '',
    aeContactElectronic: '',
    csvRowErrors: []
  };
}

function isValidUsZip(z) { return /^\d{5}(?:-\d{4})?$/.test(String(z || '').trim()); }
function isValidUsPhone(p) {
  const digits = String(p || '').replace(/\D/g, '');
  if (String(p || '').trim().startsWith('+') && !String(p || '').trim().startsWith('+1')) return false;
  return digits.length === 10 || (digits.length === 11 && digits.startsWith('1'));
}
function isValidElectronic(e) {
  const s = String(e || '').trim();
  return /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(s) || /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(s);
}
function isValidUsAddressString(addr, stateSet) {
  const s = String(addr || '').trim();
  const m = s.match(/,\s*([A-Z]{2})\s+(\d{5}(?:-\d{4})?)\s*$/);
  return Boolean(m && stateSet.has(m[1]) && s.length >= 12);
}

function buildPart740Warnings(state, rules, pdpRes, errors, infos) {
  const wDict = rules.part740Warnings || {};
  const pdpWarnings = [];
  const infoWarnings = [];

  if (state.warn740_10) {
    pdpWarnings.push({ code: '740.10', citation: wDict['740.10'].citation, text: wDict['740.10'].text });
  }
  if (state.warn740_11a) {
    let txt = wDict['740.11a'].baseText;
    if (state.warn740_11aNonSpray) txt = txt.replace('Avoid spraying in eyes. ', '');
    if (state.warn740_11aGlass) txt = txt.replace('Do not puncture or incinerate.', 'Do not break or incinerate.');
    if (state.warn740_11aChildren) txt = txt.replace('Keep out of reach of children.', 'Keep out of reach of children except under adult supervision.');
    infoWarnings.push({ code: '740.11(a)', citation: wDict['740.11a'].citation, text: txt });
  }
  if (state.warn740_11b) {
    const ex = state.warn740_11bExemption || 'none';
    if (!VALID_PROP_EXEMPTIONS.includes(ex)) errors.push(`Invalid 740.11(b)(2) exemption "${ex}".`);
    else if (ex === 'none') {
      infoWarnings.push({ code: '740.11(b)', citation: wDict['740.11b'].citation, text: wDict['740.11b'].text });
    } else if (ex === 'under_half_oz' && pdpRes.netQtyOz >= 0.5) {
      errors.push('21 CFR § 740.11(b)(2)(iv) Exemption Mismatch: Net quantity must be < 0.5 oz to claim the <1/2 oz propellant exemption.');
    } else if (ex === 'metered_under_2oz' && pdpRes.netQtyOz >= 2.0) {
      errors.push('21 CFR § 740.11(b)(2)(iii) Exemption Mismatch: Net quantity must be < 2 oz to claim the metered-valve propellant exemption.');
    } else {
      infos.push(`21 CFR § 740.11(b)(2) Propellant Warning Exempted (${ex}).`);
    }
  }
  if (state.warn740_12) {
    const txt = state.warn740_12LiquefiedPropellant !== false ? wDict['740.12'].textWithPropellant : wDict['740.12'].textNoPropellant;
    infoWarnings.push({ code: '740.12', citation: wDict['740.12'].citation, text: txt });
  }
  if (state.warn740_17) {
    if (state.warn740_17AdultOnly) {
      infos.push('21 CFR § 740.17(b) Adult-Only Exemption: Labeled exclusively for adult use (foaming bath caution omitted).');
    } else {
      if (!String(state.directions || '').trim()) {
        errors.push('21 CFR § 740.17(b): Foaming detergent bath products MUST include adequate directions for safe use.');
      }
      const txt = state.warn740_17Children ? wDict['740.17'].textChildren : wDict['740.17'].textStandard;
      infoWarnings.push({ code: '740.17', citation: wDict['740.17'].citation, text: txt });
    }
  }
  if (state.warn740_19) {
    infoWarnings.push({ code: '740.19', citation: wDict['740.19'].citation, text: wDict['740.19'].text });
  }
  if (state.warn361aCoalTar) {
    infoWarnings.push({ code: '21 U.S.C. § 361(a)', citation: wDict['361a'].citation, text: wDict['361a'].text });
    infos.push('Coal-Tar Hair Dye Note: Active caution applied under 21 U.S.C. § 361(a); 21 CFR § 740.18 remains administratively stayed (47 FR 7829).');
  }
  return { pdpWarnings, infoWarnings };
}

export function computeMocraCompliance(state, rules) {
  const errors = [...(state.csvRowErrors || [])];
  const warnings = [];
  const infos = [];
  const stateSet = new Set(rules.usStates || []);

  // 1. Field length & strict WinAnsi checks (zero silent truncation)
  for (const [k, maxLen] of Object.entries(FIELD_LIMITS)) {
    if (k === 'ingredientName') continue;
    const val = String(state[k] ?? '');
    if (val.length > maxLen) errors.push(`Field "${k}" exceeds ${maxLen} chars (${val.length}). Shorten without silent truncation.`);
    const bad = findNonWinAnsiChars(val);
    if (bad.length) errors.push(`Field "${k}" contains unsupported non-WinAnsi character(s): ${bad.join(' ')}.`);
  }
  for (const [idx, row] of (state.formulaIngredients || []).entries()) {
    const nm = String(row?.name || '');
    if (nm.length > FIELD_LIMITS.ingredientName) errors.push(`Ingredient ${idx + 1} name exceeds ${FIELD_LIMITS.ingredientName} chars.`);
    const bad = findNonWinAnsiChars(nm);
    if (bad.length) errors.push(`Ingredient ${idx + 1} contains non-WinAnsi character(s): ${bad.join(' ')}.`);
  }

  // 2. Identity & 701.11
  const brandName = String(state.brandName || '').trim();
  const productName = String(state.productName || '').trim();
  const identityStatement = String(state.identityStatement || '').trim();
  if (!productName) errors.push('Product name is required.');
  if (!identityStatement) errors.push('21 CFR § 701.11: Bold Statement of Identity on the PDP is required (e.g., "Facial Serum", "Moisturizing Cream").');

  // 3. INCI, PDP/NetQty, Claims, Part 740
  const inci = evaluateInci(state, rules);
  const pdp = evaluatePdpAndNetQty(state, rules);
  const claims = scanCosmeticClaims(state);
  const { pdpWarnings, infoWarnings } = buildPart740Warnings(state, rules, pdp, errors, infos);
  errors.push(...inci.errors, ...pdp.errors, ...claims.errors);
  warnings.push(...inci.warnings, ...pdp.warnings, ...claims.warnings);
  infos.push(...inci.infos);

  // 4. 21 CFR 701.12 Name & Place of Business
  const role = state.companyRole || 'distributed_by';
  if (!VALID_COMPANY_ROLES.includes(role)) errors.push(`Invalid companyRole "${role}".`);
  const companyName = String(state.companyName || '').trim();
  const street = String(state.streetAddress || '').trim();
  const city = String(state.city || '').trim();
  const stCode = String(state.stateCode || '').trim().toUpperCase();
  const zip = String(state.zipCode || '').trim();
  const isForeignBiz = String(state.country || 'US').trim().toUpperCase() !== 'US';

  if (!companyName) errors.push('21 CFR § 701.12(a): Corporate or business name is required.');
  if (!state.directoryListedOmitStreet && !street) {
    errors.push('21 CFR § 701.12(d): Street address is required unless omitted via current city/telephone directory checkbox.');
  }
  if (!city) errors.push('21 CFR § 701.12(d): City is required.');
  if (!isForeignBiz) {
    if (!stateSet.has(stCode)) errors.push(`21 CFR § 701.12(d): Valid 2-letter US State/Territory code required (got "${stCode || 'blank'}").`);
    if (!isValidUsZip(zip)) errors.push(`21 CFR § 701.12(d): Valid US 5-digit or 5+4 ZIP Code required (got "${zip || 'blank'}").`);
  }

  const qualifier = role === 'distributed_by' ? 'Distributed by ' : role === 'manufactured_for' ? 'Manufactured for ' : '';
  const bizUsAddrValid = !isForeignBiz && Boolean(city) && stateSet.has(stCode) && isValidUsZip(zip) && (Boolean(street) || Boolean(state.directoryListedOmitStreet));
  const bizLine1 = `${qualifier}${companyName}`;
  const bizLine2 = isForeignBiz
    ? [street, city, stCode, zip, String(state.country || '').trim()].filter(Boolean).join(', ')
    : [street, `${city}, ${stCode} ${zip}`.trim()].filter(Boolean).join(', ');

  // 5. MoCRA § 609(a) (21 U.S.C. § 364e(a)) Adverse Event Contact (IN FORCE Dec 29, 2024)
  const aeAddr = String(state.aeContactAddress || '').trim();
  const aePhone = String(state.aeContactPhone || '').trim();
  const aeElec = String(state.aeContactElectronic || '').trim();
  const hasAeBizAddr = Boolean(state.useBusinessUsAddressForAe && bizUsAddrValid && Boolean(street));
  const hasAeCustomAddr = aeAddr ? isValidUsAddressString(aeAddr, stateSet) : false;
  const hasAePhone = aePhone ? isValidUsPhone(aePhone) : false;
  const hasAeElec = aeElec ? isValidElectronic(aeElec) : false;

  if (aeAddr && !hasAeCustomAddr) {
    errors.push('MoCRA § 609(a) (21 U.S.C. § 364e(a)): Adverse event domestic address must end with ", ST 12345" (valid US state & ZIP).');
  }
  if (aePhone && !hasAePhone) {
    errors.push('MoCRA § 609(a) (21 U.S.C. § 364e(a)): Adverse event phone must be a valid 10-digit US domestic number (foreign phone numbers do not satisfy § 364e(a)).');
  }
  if (aeElec && !hasAeElec) {
    errors.push('MoCRA § 609(a) (21 U.S.C. § 364e(a)): Electronic contact must be a valid https:// website URL or email address.');
  }
  if (!hasAeBizAddr && !hasAeCustomAddr && !hasAePhone && !hasAeElec) {
    errors.push('MoCRA § 609(a) (21 U.S.C. § 364e(a)) HARD-BLOCK (In Force Dec 29, 2024): Provide >= 1 valid US domestic address (with street), 10-digit US domestic phone, OR https:// / email electronic contact for adverse event reporting.');
  }

  const aeChannels = [];
  if (hasAeCustomAddr) aeChannels.push(aeAddr);
  else if (hasAeBizAddr) aeChannels.push(bizLine2);
  if (hasAePhone) aeChannels.push(aePhone);
  if (hasAeElec) aeChannels.push(aeElec);
  const aeContactLine = aeChannels.length ? `Questions or Adverse Events (MoCRA § 609): ${aeChannels.join(' | ')}` : '';
  const proStatement = state.professionalUseOnly ? (rules.mocra609?.professionalUseStatement || 'For administration or use by licensed professionals only.') : '';

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    infos,
    brandName,
    productName,
    identityStatement,
    subtitle: String(state.subtitle || '').trim(),
    directions: String(state.directions || '').trim(),
    marketingClaims: String(state.marketingClaims || '').trim(),
    inci,
    pdp,
    pdpWarnings,
    infoWarnings,
    proStatement,
    bizLine1,
    bizLine2,
    aeContactLine,
    aeValidChannels: { bizUsAddress: hasAeBizAddr, customUsAddress: hasAeCustomAddr, usPhone: hasAePhone, electronic: hasAeElec },
    mocra609bDisclosure: rules.mocra609?.fragranceAllergenDisclosure || ''
  };
}
