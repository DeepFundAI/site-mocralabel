// RFC 4180 Offline CSV Batch Parser (<=100 rows) + Persistent Shared-Header Merger (#1405 P1-1)
import { computeMocraCompliance, createBlankState } from './mocra-engine.mjs';
import { layoutForTemplate } from './label-layout.mjs';

export const MAX_CSV_ROWS = 100;

export function parseCsvMatrix(text) {
  const rows = [];
  let row = [];
  let cur = '';
  let inQuotes = false;
  const s = String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (inQuotes) {
      if (ch === '"' && s[i + 1] === '"') { cur += '"'; i += 1; }
      else if (ch === '"') inQuotes = false;
      else cur += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cur); cur = '';
    } else if (ch === '\n') {
      row.push(cur); rows.push(row); row = []; cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.length || row.length) { row.push(cur); rows.push(row); }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

function parseWarningFlags(rawStr, rowErrors, rowNum) {
  const flags = {
    warn740_10: false, warn740_11a: false, warn740_11b: false, warn740_12: false,
    warn740_17: false, warn740_17Children: false, warn740_19: false, warn361aCoalTar: false
  };
  const tokens = String(rawStr || '').split(';').map((t) => t.trim().toLowerCase()).filter(Boolean);
  const known = {
    '740.10': () => { flags.warn740_10 = true; },
    '740.11a': () => { flags.warn740_11a = true; },
    '740.11b': () => { flags.warn740_11b = true; },
    '740.12': () => { flags.warn740_12 = true; },
    '740.17': () => { flags.warn740_17 = true; },
    '740.17_children': () => { flags.warn740_17 = true; flags.warn740_17Children = true; },
    '740.19': () => { flags.warn740_19 = true; },
    '361a': () => { flags.warn361aCoalTar = true; }
  };
  for (const tok of tokens) {
    if (known[tok]) known[tok]();
    else rowErrors.push(`Row ${rowNum}: unknown warning token "${tok}" (use 740.10, 740.11a, 740.11b, 740.12, 740.17, 740.17_children, 740.19, 361a).`);
  }
  return flags;
}

export function parseBatchCsvRows(csvText, sharedHeader, template, rules, allTemplates) {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length < 2) {
    return { ok: false, fatalError: 'CSV must include a header row and at least 1 cosmetic SKU row.', items: [] };
  }
  const headers = matrix[0].map((h) => h.trim().toLowerCase());
  const dataRows = matrix.slice(1);
  if (dataRows.length > MAX_CSV_ROWS) {
    return { ok: false, fatalError: `CSV has ${dataRows.length} rows, exceeding the ${MAX_CSV_ROWS}-row offline batch limit.`, items: [] };
  }

  const requiredCols = ['product_name', 'identity_statement', 'product_form', 'net_qty_oz', 'inci_list'];
  const missing = requiredCols.filter((c) => !headers.includes(c));
  if (missing.length) {
    return { ok: false, fatalError: `Missing required CSV column(s): ${missing.join(', ')}`, items: [] };
  }

  const cell = (r, col) => {
    const idx = headers.indexOf(col);
    return idx >= 0 && idx < r.length ? String(r[idx] ?? '').trim() : '';
  };

  const items = dataRows.map((r, i) => {
    const rowNum = i + 2;
    const csvRowErrors = [];
    if (r.length !== headers.length) {
      csvRowErrors.push(`Row ${rowNum} has ${r.length} columns (expected ${headers.length}). Check commas or quotes.`);
    }
    const warnFlags = parseWarningFlags(cell(r, 'warnings'), csvRowErrors, rowNum);
    const proRaw = cell(r, 'pro_only').toLowerCase();
    if (proRaw && !['true', 'false', '1', '0', 'yes', 'no'].includes(proRaw)) {
      csvRowErrors.push(`Row ${rowNum}: pro_only must be true or false (got "${proRaw}").`);
    }
    const shape = cell(r, 'pdp_shape') || 'rectangular';
    const hVal = cell(r, 'pdp_h_in') || '3.0';
    const wOrD = cell(r, 'pdp_w_or_d_in') || '2.0';

    const baseState = {
      ...createBlankState(),
      ...warnFlags,
      productName: cell(r, 'product_name'),
      identityStatement: cell(r, 'identity_statement'),
      subtitle: cell(r, 'subtitle'),
      productForm: cell(r, 'product_form'),
      netQtyValue: cell(r, 'net_qty_oz'),
      pdpShape: shape,
      pdpHeightIn: hVal,
      pdpWidthIn: wOrD,
      pdpDiameterIn: wOrD,
      availableSurfaceSqIn: cell(r, 'avail_sq_in'),
      inciMode: 'presorted',
      presortedInci: cell(r, 'inci_list'),
      mayContainColors: cell(r, 'may_contain'),
      directions: cell(r, 'directions'),
      marketingClaims: cell(r, 'marketing_claims'),
      professionalUseOnly: proRaw === 'true' || proRaw === '1' || proRaw === 'yes',
      rowOverrides: {
        brandName: cell(r, 'brand_name'),
        companyRole: cell(r, 'company_role'),
        companyName: cell(r, 'company_name'),
        streetAddress: cell(r, 'street_address'),
        city: cell(r, 'city'),
        stateCode: cell(r, 'state_code'),
        zipCode: cell(r, 'zip_code'),
        aeContactPhone: cell(r, 'ae_phone'),
        aeContactElectronic: cell(r, 'ae_electronic')
      },
      csvRowErrors
    };
    return evaluateBatchItem(rowNum, baseState, sharedHeader, template, rules, allTemplates);
  });

  return { ok: true, fatalError: '', items };
}

function evaluateBatchItem(rowNum, baseState, sharedHeader, template, rules, allTemplates) {
  const ov = baseState.rowOverrides || {};
  const merged = {
    ...baseState,
    templateId: template.id,
    brandName: ov.brandName || sharedHeader.brandName || '',
    companyRole: ov.companyRole || sharedHeader.companyRole || 'distributed_by',
    companyName: ov.companyName || sharedHeader.companyName || '',
    streetAddress: ov.streetAddress || sharedHeader.streetAddress || '',
    city: ov.city || sharedHeader.city || '',
    stateCode: ov.stateCode || sharedHeader.stateCode || '',
    zipCode: ov.zipCode || sharedHeader.zipCode || '',
    useBusinessUsAddressForAe: true,
    aeContactPhone: ov.aeContactPhone || sharedHeader.aeContactPhone || '',
    aeContactElectronic: ov.aeContactElectronic || sharedHeader.aeContactElectronic || '',
    // Persistent merge of original CSV structural errors (#1405 P1-1)
    csvRowErrors: [...(baseState.csvRowErrors || [])]
  };
  const computed = computeMocraCompliance(merged, rules);
  const layout = computed.valid
    ? layoutForTemplate(computed, template, allTemplates)
    : { fits: false, mode: 'blocked', overflowPt: 0, panels: [], recommendedTemplates: [] };
  const ready = computed.valid && layout.fits;
  return { rowNum, baseState, computed, layout, ready };
}

export function applySharedHeaderToBatch(existingItems, sharedHeader, template, rules, allTemplates) {
  return existingItems.map((it) =>
    evaluateBatchItem(it.rowNum, it.baseState, sharedHeader, template, rules, allTemplates)
  );
}
