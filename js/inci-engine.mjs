// 21 CFR 701.3 INCI Engine: Formulation % (integer basis points 10000 = 100.00%) + Pre-Sorted INCI
// Enforces 34 non-adopted dye hard-blocks (701.3(c)(2)(i)(a)), 8 established names (701.30), May Contain color-only (701.3(g))

const NON_COLOR_BASE_TERMS = new Set([
  'water', 'aqua', 'glycerin', 'butylene glycol', 'propanediol', 'squalane', 'dimethicone',
  'niacinamide', 'panthenol', 'tocopherol', 'phenoxyethanol', 'ethylhexylglycerin', 'fragrance',
  'parfum', 'alcohol', 'alcohol denat', 'cetearyl alcohol', 'caprylic/capric triglyceride',
  'shea butter', 'butyrospermum parkii (shea) butter', 'sodium hyaluronate', 'hyaluronic acid',
  'citric acid', 'xanthan gum', 'carbomer', 'ceramide np', 'cetyl alcohol', 'stearic acid',
  'petrolatum', 'mineral oil', 'cyclopentasiloxane', 'polysorbate 20', 'sodium laureth sulfate'
]);

const COLOR_HINT_RE = /\b(ci\s*\d{4,5}|iron oxides?|titanium dioxide|mica|ultramarines?|chromium|carmine|ferric|manganese violet|bismuth oxychloride|tin oxide|red\s*\d+|yellow\s*\d+|blue\s*\d+|green\s*\d+|orange\s*\d+|violet\s*\d+|ext\.?\s*d&c|fd&c|d&c|lake|bronze powder|copper powder|aluminum powder|zinc oxide|kaolin|carbon black|guanine|caramel|annatto|beta-carotene|chlorophyllin|dihydroxyacetone|henna|mica)\b/i;

export function normalizeName(str) {
  return String(str || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function parsePctToBasisPoints(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return { ok: false, reason: 'Percentage is required.' };
  if (!/^\d+(?:\.\d+)?$/.test(s)) return { ok: false, reason: `Invalid percentage "${s}" (use positive number with <=2 decimals).` };
  const [intPart, decPart = ''] = s.split('.');
  if (decPart.length > 2) return { ok: false, reason: `Percentage "${s}" exceeds 2 decimal places.` };
  const bps = Number(intPart) * 100 + Number(decPart.padEnd(2, '0'));
  if (!Number.isFinite(bps) || bps <= 0 || bps > 10000) {
    return { ok: false, reason: `Percentage "${s}" must be > 0.00% and <= 100.00%.` };
  }
  return { ok: true, bps };
}

export function formatBasisPoints(bps) {
  const whole = Math.floor(bps / 100);
  const frac = String(bps % 100).padStart(2, '0');
  return `${whole}.${frac}`;
}

export function splitInciList(rawStr) {
  const out = [];
  let cur = '';
  let depth = 0;
  const s = String(rawStr || '');
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch === '(') { depth += 1; cur += ch; }
    else if (ch === ')') { depth = Math.max(0, depth - 1); cur += ch; }
    else if (ch === ',' && depth === 0) {
      const prev = s[i - 1] || '';
      const next = s[i + 1] || '';
      // Keep IUPAC numeric locants intact (e.g. 1,2-Hexanediol, 1,1-difluoroethane, 2,4-diaminoanisole)
      if (/\d/.test(prev) && /\d/.test(next)) {
        cur += ch;
      } else {
        if (cur.trim()) out.push(cur.trim());
        cur = '';
      }
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

export function evaluateInci(state, rules) {
  const errors = [];
  const warnings = [];
  const infos = [];
  const dyeSet = new Set((rules.nonAdoptedDyes701_3 || []).map(normalizeName));
  const estList = rules.establishedNames701_30 || [];
  const estSet = new Map(estList.map((e) => [normalizeName(e.established), e]));
  const estChemMap = new Map(estList.map((e) => [normalizeName(e.chemical), e]));
  const euAllergens = new Map((rules.mocra609?.voluntaryEuIfra24Allergens || []).map((a) => [normalizeName(a), a]));

  const mode = state.inciMode || 'formulation';
  let sortedNames = [];
  let totalBps = 0;
  let above1Count = 0;
  let atOrBelow1Count = 0;
  let colorCount = 0;

  if (mode === 'formulation') {
    const rows = Array.isArray(state.formulaIngredients) ? state.formulaIngredients : [];
    if (rows.length === 0) {
      errors.push('21 CFR § 701.3(a): Add at least 1 cosmetic ingredient.');
    }
    const seen = new Set();
    const above1 = [];
    const atOrBelow1 = [];
    const colors = [];

    rows.forEach((row, idx) => {
      const name = String(row?.name || '').trim();
      if (!name) {
        errors.push(`Ingredient row ${idx + 1}: INCI name is required.`);
        return;
      }
      const key = normalizeName(name);
      if (seen.has(key)) errors.push(`Ingredient row ${idx + 1}: duplicate ingredient "${name}".`);
      seen.add(key);

      const parsed = parsePctToBasisPoints(row.pct);
      if (!parsed.ok) {
        errors.push(`Ingredient "${name}": ${parsed.reason}`);
        return;
      }
      totalBps += parsed.bps;
      const entry = { name, bps: parsed.bps, idx, isColor: Boolean(row.isColorAdditive) };
      if (entry.isColor) colors.push(entry);
      else if (entry.bps > 100) above1.push(entry);
      else atOrBelow1.push(entry);
    });

    if (rows.length > 0 && errors.length === 0 && totalBps !== 10000) {
      errors.push(`21 CFR § 701.3(f) Mass Conservation: Formulation percentages sum to ${formatBasisPoints(totalBps)}% (must equal exact 100.00%).`);
    }

    above1.sort((a, b) => (b.bps - a.bps) || (a.idx - b.idx));
    atOrBelow1.sort((a, b) => (b.bps - a.bps) || (a.idx - b.idx));
    above1Count = above1.length;
    atOrBelow1Count = atOrBelow1.length;
    colorCount = colors.length;
    sortedNames = [...above1, ...atOrBelow1, ...colors].map((x) => x.name);
  } else if (mode === 'presorted') {
    sortedNames = splitInciList(state.presortedInci);
    if (sortedNames.length === 0) {
      errors.push('21 CFR § 701.3(a): Enter at least 1 INCI ingredient in Pre-Sorted mode.');
    }
  } else {
    errors.push(`Invalid inciMode "${mode}".`);
  }

  // Optional May Contain (+/-): strictly color additives per 21 CFR 701.3(g)
  const mayContainNames = splitInciList(state.mayContainColors);
  for (const mc of mayContainNames) {
    const key = normalizeName(mc);
    if (NON_COLOR_BASE_TERMS.has(key) || !COLOR_HINT_RE.test(mc)) {
      errors.push(`21 CFR § 701.3(g) Violation: "May Contain (+/-)" is strictly restricted to color additives; "${mc}" is not a recognized cosmetic color additive.`);
    }
  }

  // Check all declared names + May Contain against 34 non-adopted dyes (701.3(c)(2)(i)(a)) and 8 established names (701.30)
  const allNames = [...sortedNames, ...mayContainNames];
  const matched701_30 = [];
  const matchedEuAllergens = [];

  for (const nm of allNames) {
    const key = normalizeName(nm);
    if (dyeSet.has(key)) {
      errors.push(`21 CFR § 701.3(c)(2)(i)(a) HARD-BLOCK: "${nm}" is one of the 34 non-adopted CTFA dye names prohibited for US cosmetic labeling.`);
    }
    if (estSet.has(key)) {
      matched701_30.push(estSet.get(key).established);
    } else if (estChemMap.has(key)) {
      const target = estChemMap.get(key).established;
      errors.push(`21 CFR § 701.30 Established Name Required: Replace chemical name "${nm}" with mandatory established label name "${target}".`);
    }
    if (euAllergens.has(key) && !matchedEuAllergens.includes(euAllergens.get(key))) {
      matchedEuAllergens.push(euAllergens.get(key));
    }
  }

  if (matched701_30.length) {
    infos.push(`21 CFR § 701.30 Established Name Verified: ${matched701_30.join(', ')}.`);
  }

  const hasGenericFragrance = sortedNames.some((n) => /^(fragrance|parfum)(\s*\(.*\))?$/i.test(n.trim()));
  if (state.enableEuAllergenCheck) {
    if (matchedEuAllergens.length) {
      infos.push(`Voluntary EU/IFRA 24 Allergen Check (Advisory — Pending FDA MoCRA § 609(b)): Detected ${matchedEuAllergens.length} listed allergen(s): ${matchedEuAllergens.join(', ')}.`);
    } else if (hasGenericFragrance) {
      infos.push('Voluntary EU/IFRA 24 Allergen Check (Advisory — Pending FDA MoCRA § 609(b)): Generic "Fragrance/Parfum" declared (federally lawful in US as of Dec 2026); obtain IFRA/supplier allergen sheet before EU export or future FDA § 609(b) rulemaking.');
    } else {
      infos.push('Voluntary EU/IFRA 24 Allergen Check (Advisory — Pending FDA MoCRA § 609(b)): 0 of 24 EU/IFRA fragrance allergens detected in INCI list.');
    }
  }

  const ingredientsLine = sortedNames.length ? `INGREDIENTS: ${sortedNames.join(', ')}.` : '';
  const mayContainLine = mayContainNames.length ? `May Contain (+/-): ${mayContainNames.join(', ')}.` : '';

  return {
    mode,
    sortedNames,
    mayContainNames,
    totalBps,
    totalPctText: mode === 'formulation' ? `${formatBasisPoints(totalBps)}%` : 'Pre-Sorted',
    above1Count,
    atOrBelow1Count,
    colorCount,
    ingredientsLine,
    mayContainLine,
    matched701_30,
    matchedEuAllergens,
    errors,
    warnings,
    infos
  };
}
