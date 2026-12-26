// Cosmetic-vs-Drug Claim Linter (21 U.S.C. 321(g)/(i) + 21 CFR 701.3(d)), 740.12(c) Hygiene Ban, & 701.2(b)(2) Foreign-Language Check

const DRUG_CLAIM_PATTERNS = [
  { re: /\b(acne|eczema|psoriasis|rosacea|dermatitis|seborrheic|ringworm|athlete'?s\s+foot|fungal\s+infection|cold\s+sore|herpes)\b/i,
    rule: '21 U.S.C. § 321(g) Disease/Medical Claim',
    fix: 'Cosmetic labels cannot name skin diseases. Use an OTC Drug Facts label under 21 CFR § 201.66 or rephrase to cosmetic appearance (e.g., "cleanses blemish-prone skin").' },
  { re: /\b(treats?|cures?|heals?|prevents?\s+(disease|infection|acne|eczema)|relieves?\s+pain|numbs?)\b/i,
    rule: '21 U.S.C. § 321(g) Therapeutic Drug Claim',
    fix: 'Remove therapeutic verbs ("treats/cures/heals") or convert to an FDA OTC Drug Facts panel (21 CFR § 201.66).' },
  { re: /\b(anti[- ]?inflammatory|reduces?\s+inflammation|antibacterial|antimicrobial|antifungal|antiseptic|kills?\s+(bacteria|germs|viruses|fungi)|disinfects?|sanitizes?)\b/i,
    rule: '21 U.S.C. § 321(g) Antimicrobial / Anti-Inflammatory Drug Claim',
    fix: 'Antimicrobial/anti-inflammatory claims trigger OTC drug regulation under 21 CFR § 201.66.' },
  { re: /\b(regrows?\s+hair|hair\s+regrowth|stimulates?\s+collagen|boosts?\s+collagen\s+production|repairs?\s+dna|cellular\s+regeneration)\b/i,
    rule: '21 U.S.C. § 321(g) Structure/Function Drug Claim',
    fix: 'Replace physiological structure/function claims with appearance language (e.g., "improves the appearance of fine lines" or "adds the look of volume").' },
  { re: /\b(spf\s*\d*|broad[- ]?spectrum|sunscreen|sunblock|uv\s+protection|protects?\s+against\s+sunburn|antiperspirant|anti[- ]?dandruff|dandruff\s+control|skin\s+protectant|wart\s+remover|fluoride\s+anticavity)\b/i,
    rule: '21 CFR § 701.3(d) / § 201.66 Dual OTC Drug-Cosmetic Trigger',
    fix: 'Products with sunscreen/SPF, antiperspirant, or anti-dandruff claims are OTC drugs and MUST use an FDA Drug Facts panel under 21 CFR § 201.66.' },
  { re: /\b(fda[- ]?approved|approved\s+by\s+(the\s+)?fda|fda[- ]?certified)\b/i,
    rule: '21 U.S.C. § 362 / 21 CFR § 701.1 Misbranding (False FDA Approval)',
    fix: 'FDA does not approve cosmetic products (other than certain color additives). Remove "FDA approved" claims.' }
];

const HYGIENE_740_12_RE = /\bhygien(e|ic|ically)\b/i;

const FOREIGN_LANG_PATTERNS = [
  { lang: 'French', re: /\b(cr[eè]me\s+de\s+(nuit|jour)|s[eé]rum\s+visage|mode\s+d['’]emploi|ingr[eé]dients|nettoie\s+en\s+douceur|soin\s+hydratant|pour\s+usage\s+externe)\b/i },
  { lang: 'Spanish', re: /\b(crema\s+hidratante|modo\s+de\s+empleo|para\s+uso\s+externo|ingredientes|cuidado\s+de\s+la\s+piel|mantener\s+fuera\s+del\s+alcance)\b/i },
  { lang: 'German', re: /\b(feuchtigkeitscreme|anwendung|nur\s+zur\s+[aä]u[sß]erlichen|inhaltsstoffe)\b/i },
  { lang: 'Italian', re: /\b(crema\s+viso|per\s+uso\s+esterno|modalit[aà]\s+d['’]uso|ingredienti)\b/i }
];

export function scanCosmeticClaims(state) {
  const errors = [];
  const warnings = [];
  const fields = [
    ['Product Name', state.productName],
    ['Identity Statement', state.identityStatement],
    ['Subtitle', state.subtitle],
    ['Directions', state.directions],
    ['Marketing Claims', state.marketingClaims]
  ];

  const seenRules = new Set();
  for (const [label, rawVal] of fields) {
    const val = String(rawVal || '').trim();
    if (!val) continue;

    for (const pat of DRUG_CLAIM_PATTERNS) {
      const m = val.match(pat.re);
      if (m) {
        const key = `${label}:${pat.rule}:${m[0].toLowerCase()}`;
        if (!seenRules.has(key)) {
          seenRules.add(key);
          errors.push(`${pat.rule} in ${label}: matched "${m[0]}". ${pat.fix}`);
        }
      }
    }

    if (state.warn740_12 && HYGIENE_740_12_RE.test(val)) {
      const m = val.match(HYGIENE_740_12_RE);
      errors.push(`21 CFR § 740.12(c) HARD-BLOCK in ${label}: word "${m[0]}" is strictly prohibited on feminine deodorant spray labels (renders product misbranded under FD&C Act § 602(a)).`);
    }

    for (const fl of FOREIGN_LANG_PATTERNS) {
      const m = val.match(fl.re);
      if (m) {
        warnings.push(`21 CFR § 701.2(b)(2) Bilingual Advisory (${fl.lang}) in ${label}: "${m[0]}" detected. If a US cosmetic label contains any foreign-language representation, ALL mandatory FDA declarations must also appear in ${fl.lang}.`);
      }
    }
  }

  return { errors, warnings, passed: errors.length === 0 };
}
