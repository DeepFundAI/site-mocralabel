// Form DOM binding helpers for MoCRALabel Local Workbench (strict validity.badInput guard, zero silent truncation)

const el = (id) => document.getElementById(id);

function readNumInput(id) {
  const node = el(id);
  if (!node) return '';
  if (node.validity && node.validity.badInput) return 'INVALID';
  return node.value;
}

export function renderFormulaRows(state, onMutate) {
  const host = el('formulaList');
  if (!host) return;
  host.textContent = '';
  (state.formulaIngredients || []).forEach((row, idx) => {
    const div = document.createElement('div');
    div.className = 'ing-row';

    const nameIn = document.createElement('input');
    nameIn.type = 'text';
    nameIn.placeholder = 'INCI name (e.g. Glycerin)';
    nameIn.value = row.name || '';
    nameIn.dataset.ingIdx = String(idx);
    nameIn.dataset.ingField = 'name';
    nameIn.addEventListener('input', () => {
      state.formulaIngredients[idx].name = nameIn.value;
      onMutate();
    });

    const pctIn = document.createElement('input');
    pctIn.type = 'number';
    pctIn.step = '0.01';
    pctIn.placeholder = '% w/w';
    pctIn.value = row.pct ?? '';
    pctIn.dataset.ingIdx = String(idx);
    pctIn.dataset.ingField = 'pct';
    pctIn.addEventListener('input', () => {
      state.formulaIngredients[idx].pct = (pctIn.validity && pctIn.validity.badInput) ? 'INVALID' : pctIn.value;
      onMutate();
    });

    const colorLbl = document.createElement('label');
    colorLbl.className = 'check-label';
    const colorCb = document.createElement('input');
    colorCb.type = 'checkbox';
    colorCb.checked = Boolean(row.isColorAdditive);
    colorCb.addEventListener('change', () => {
      state.formulaIngredients[idx].isColorAdditive = colorCb.checked;
      onMutate();
    });
    colorLbl.append(colorCb, document.createTextNode('Color'));

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn-sm';
    delBtn.textContent = 'Remove';
    delBtn.addEventListener('click', () => {
      state.formulaIngredients.splice(idx, 1);
      renderFormulaRows(state, onMutate);
      onMutate();
    });

    div.append(nameIn, pctIn, colorLbl, delBtn);
    host.appendChild(div);
  });
}

export function syncVisibility(state) {
  const shape = state.pdpShape || 'rectangular';
  el('wrapPdpH')?.classList.toggle('hidden', shape === 'circular_top');
  el('wrapPdpW')?.classList.toggle('hidden', shape !== 'rectangular');
  el('wrapPdpD')?.classList.toggle('hidden', shape === 'rectangular');

  const isFormula = (state.inciMode || 'formulation') === 'formulation';
  el('formulaPane')?.classList.toggle('hidden', !isFormula);
  el('presortedPane')?.classList.toggle('hidden', isFormula);
  el('btnModeFormula')?.classList.toggle('active', isFormula);
  el('btnModePresorted')?.classList.toggle('active', !isFormula);

  el('sub740_11a')?.classList.toggle('hidden', !state.warn740_11a);
  el('sub740_11b')?.classList.toggle('hidden', !state.warn740_11b);
  el('sub740_12')?.classList.toggle('hidden', !state.warn740_12);
  el('sub740_17')?.classList.toggle('hidden', !state.warn740_17);
}

const TEXT_FIELDS = [
  ['fBrandName', 'brandName'], ['fProductName', 'productName'], ['fIdentityStatement', 'identityStatement'],
  ['fSubtitle', 'subtitle'], ['fPdpShape', 'pdpShape'], ['fProductForm', 'productForm'],
  ['fNetQtyOverride', 'netQtyOverrideText'], ['fPresortedInci', 'presortedInci'],
  ['fMayContain', 'mayContainColors'], ['fW11bExemption', 'warn740_11bExemption'],
  ['fDirections', 'directions'], ['fMarketingClaims', 'marketingClaims'],
  ['fCompanyRole', 'companyRole'], ['fCompanyName', 'companyName'], ['fStreetAddress', 'streetAddress'],
  ['fCity', 'city'], ['fStateCode', 'stateCode'], ['fZipCode', 'zipCode'], ['fCountry', 'country'],
  ['fAePhone', 'aeContactPhone'], ['fAeElectronic', 'aeContactElectronic'], ['fAeAddress', 'aeContactAddress']
];

const NUM_FIELDS = [
  ['fPdpHeightIn', 'pdpHeightIn'], ['fPdpWidthIn', 'pdpWidthIn'],
  ['fPdpDiameterIn', 'pdpDiameterIn'], ['fAvailSurface', 'availableSurfaceSqIn'],
  ['fNetQtyValue', 'netQtyValue']
];

const BOOL_FIELDS = [
  ['fBlownEmbossed', 'blownEmbossed'], ['fProOnly', 'professionalUseOnly'],
  ['fEuAllergenCheck', 'enableEuAllergenCheck'], ['fWarn740_10', 'warn740_10'],
  ['fWarn740_11a', 'warn740_11a'], ['fW11aChildren', 'warn740_11aChildren'],
  ['fW11aGlass', 'warn740_11aGlass'], ['fW11aNonSpray', 'warn740_11aNonSpray'],
  ['fWarn740_11b', 'warn740_11b'], ['fWarn740_12', 'warn740_12'],
  ['fW12Propellant', 'warn740_12LiquefiedPropellant'], ['fWarn740_17', 'warn740_17'],
  ['fW17Adult', 'warn740_17AdultOnly'], ['fW17Children', 'warn740_17Children'],
  ['fWarn740_19', 'warn740_19'], ['fWarn361a', 'warn361aCoalTar'],
  ['fOmitStreet', 'directoryListedOmitStreet'], ['fUseBizForAe', 'useBusinessUsAddressForAe']
];

export function populateFormFromState(state, onMutate) {
  for (const [id, key] of [...TEXT_FIELDS, ...NUM_FIELDS]) {
    if (el(id)) el(id).value = state[key] ?? '';
  }
  for (const [id, key] of BOOL_FIELDS) {
    if (el(id)) el(id).checked = Boolean(state[key]);
  }
  renderFormulaRows(state, onMutate);
  syncVisibility(state);
}

export function readFormIntoState(state) {
  for (const [id, key] of TEXT_FIELDS) {
    if (el(id)) state[key] = el(id).value;
  }
  for (const [id, key] of NUM_FIELDS) {
    if (el(id)) state[key] = readNumInput(id);
  }
  for (const [id, key] of BOOL_FIELDS) {
    if (el(id)) state[key] = Boolean(el(id).checked);
  }
  syncVisibility(state);
}

export function bindFormListeners(state, onMutate) {
  for (const [id] of [...TEXT_FIELDS, ...NUM_FIELDS, ...BOOL_FIELDS]) {
    const node = el(id);
    if (!node) continue;
    const evt = (node.tagName === 'SELECT' || node.type === 'checkbox') ? 'change' : 'input';
    node.addEventListener(evt, () => {
      readFormIntoState(state);
      onMutate();
    });
  }
  el('btnModeFormula')?.addEventListener('click', () => {
    state.inciMode = 'formulation';
    if (!state.formulaIngredients.length) {
      state.formulaIngredients.push({ name: 'Water (Aqua)', pct: '100.00', isColorAdditive: false });
    }
    renderFormulaRows(state, onMutate);
    syncVisibility(state);
    onMutate();
  });
  el('btnModePresorted')?.addEventListener('click', () => {
    state.inciMode = 'presorted';
    syncVisibility(state);
    onMutate();
  });
  el('btnAddIngredient')?.addEventListener('click', () => {
    state.formulaIngredients.push({ name: '', pct: '', isColorAdditive: false });
    renderFormulaRows(state, onMutate);
    onMutate();
  });
}
