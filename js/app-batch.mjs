// Batch CSV Studio controller (/batch-csv/) — 100 rows offline, persistent shared-header merge (#1405 P1-1) & csvDirty guard
import { MOCRA_RULES, US_TEMPLATES, CSV_SAMPLES } from './data-bundle.mjs';
import { parseBatchCsvRows, applySharedHeaderToBatch } from './csv-batch.mjs';
import { generateBatchSheetPdf } from './pdf-generator.mjs';
import { downloadPdfBytes, downloadCsvText } from './export-utils.mjs';

const el = (id) => document.getElementById(id);
let activePackId = CSV_SAMPLES.packs[0].id;
let activeTemplateId = CSV_SAMPLES.packs[0].recommendedTemplateId;
let parsedItems = [];
let csvDirty = false;
let fatalCsvError = '';

const HEADER_FIELDS = [
  ['bBrandName', 'brandName'], ['bCompanyRole', 'companyRole'], ['bCompanyName', 'companyName'],
  ['bStreetAddress', 'streetAddress'], ['bCity', 'city'], ['bStateCode', 'stateCode'],
  ['bZipCode', 'zipCode'], ['bAePhone', 'aeContactPhone'], ['bAeElectronic', 'aeContactElectronic']
];

function getTemplate(id) {
  return US_TEMPLATES.templates.find((t) => t.id === id) || US_TEMPLATES.templates[3];
}

function readSharedHeader() {
  const hdr = {};
  for (const [id, key] of HEADER_FIELDS) hdr[key] = el(id)?.value || '';
  return hdr;
}

function writeSharedHeader(hdr) {
  for (const [id, key] of HEADER_FIELDS) {
    if (el(id)) el(id).value = hdr[key] ?? '';
  }
}

function renderTemplateBar() {
  const bar = el('batchTemplateBar');
  bar.textContent = '';
  for (const t of US_TEMPLATES.templates) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `chip${t.id === activeTemplateId ? ' active' : ''}`;
    btn.dataset.templateId = t.id;
    btn.textContent = t.name;
    btn.addEventListener('click', () => {
      activeTemplateId = t.id;
      renderTemplateBar();
      if (!csvDirty && parsedItems.length) {
        parsedItems = applySharedHeaderToBatch(parsedItems, readSharedHeader(), getTemplate(activeTemplateId), MOCRA_RULES, US_TEMPLATES.templates);
        renderQueue();
      }
    });
    bar.appendChild(btn);
  }
}

function renderPackBar() {
  const bar = el('packBar');
  bar.textContent = '';
  for (const pack of CSV_SAMPLES.packs) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `chip${pack.id === activePackId ? ' active' : ''}`;
    btn.dataset.packId = pack.id;
    btn.textContent = pack.name;
    btn.addEventListener('click', () => loadPack(pack.id));
    bar.appendChild(btn);
  }
}

function loadPack(packId) {
  const pack = CSV_SAMPLES.packs.find((p) => p.id === packId) || CSV_SAMPLES.packs[0];
  activePackId = pack.id;
  activeTemplateId = pack.recommendedTemplateId;
  writeSharedHeader(pack.sharedHeader);
  el('csvInput').value = pack.csv;
  csvDirty = false;
  renderPackBar();
  renderTemplateBar();
  runFullParse();
}

function runFullParse() {
  const res = parseBatchCsvRows(el('csvInput').value, readSharedHeader(), getTemplate(activeTemplateId), MOCRA_RULES, US_TEMPLATES.templates);
  csvDirty = false;
  if (!res.ok) {
    fatalCsvError = res.fatalError;
    parsedItems = [];
  } else {
    fatalCsvError = '';
    parsedItems = res.items;
  }
  renderQueue();
}

function renderQueue() {
  const tbody = el('batchTbody');
  const statusEl = el('batchStatus');
  const btnExport = el('btnExportBatchPdf');
  const countBadge = el('batchCountBadge');
  tbody.textContent = '';
  statusEl.classList.remove('warn-banner', 'danger-banner');

  if (csvDirty) {
    btnExport.disabled = true;
    statusEl.classList.add('warn-banner');
    statusEl.textContent = 'UNPARSED CSV EDITS — Click "Parse & Audit CSV" to re-audit before exporting.';
    return;
  }

  if (fatalCsvError) {
    btnExport.disabled = true;
    countBadge.textContent = '0 rows';
    statusEl.classList.add('danger-banner');
    statusEl.textContent = `LOCKED: ${fatalCsvError}`;
    return;
  }

  const readyCount = parsedItems.filter((x) => x.ready).length;
  const overflowCount = parsedItems.filter((x) => x.computed.valid && !x.layout.fits).length;
  const blockedCount = parsedItems.length - readyCount;
  countBadge.textContent = `${readyCount}/${parsedItems.length} ready`;
  countBadge.className = `badge ${blockedCount === 0 && parsedItems.length > 0 ? 'ok' : 'danger'}`;

  for (const it of parsedItems) {
    const tr = document.createElement('tr');
    const td1 = document.createElement('td');
    td1.textContent = String(it.rowNum);

    const td2 = document.createElement('td');
    td2.textContent = `${it.computed.productName || '(blank)'} — ${it.computed.identityStatement || '(missing 701.11)'}`;

    const td3 = document.createElement('td');
    td3.textContent = `${it.computed.pdp.pdpAreaSqIn} sq in (${it.computed.pdp.tierFraction}) | ${it.computed.pdp.netQtyLine || 'INVALID'}`;

    const td4 = document.createElement('td');
    if (it.layout.fits && it.layout.metrics) {
      const m = it.layout.metrics;
      td4.textContent = `PASS · Net ${m.netQtyCapHeightPt}pt / INCI ${m.inciPhysicalHeightPt}pt / 740 ${m.warnPhysicalHeightPt}pt`;
    } else if (it.computed.valid) {
      td4.textContent = `OVERFLOW (+${it.layout.overflowPt}pt)`;
    } else {
      td4.textContent = 'BLOCKED';
    }

    const td5 = document.createElement('td');
    if (it.ready) {
      td5.textContent = 'PASS — Ready to print';
    } else if (!it.computed.valid) {
      td5.textContent = it.computed.errors.join(' | ');
    } else {
      const recs = it.layout.recommendedTemplates.map((r) => r.name).join(', ') || '4"x6" Thermal';
      td5.textContent = `OVERFLOW HARD-BLOCK: Switch die to ${recs}.`;
    }

    tr.append(td1, td2, td3, td4, td5);
    tbody.appendChild(tr);
  }

  const allReady = parsedItems.length > 0 && blockedCount === 0;
  btnExport.disabled = !allReady;
  if (allReady) {
    statusEl.textContent = `PASS: All ${parsedItems.length} SKU(s) passed 21 CFR 701/740, MoCRA § 609, and statutory font floors for ${getTemplate(activeTemplateId).shortName}.`;
  } else if (overflowCount > 0 && overflowCount === blockedCount) {
    statusEl.classList.add('danger-banner');
    statusEl.textContent = `OVERFLOW HARD-BLOCK: ${overflowCount} of ${parsedItems.length} SKU(s) exceed ${getTemplate(activeTemplateId).shortName} at statutory font floors. Switch to a larger print die.`;
  } else {
    statusEl.classList.add('danger-banner');
    statusEl.textContent = `LOCKED: ${blockedCount} of ${parsedItems.length} SKU(s) have compliance or geometry errors. Fix all rows to unlock Batch PDF export.`;
  }
}

for (const [id] of HEADER_FIELDS) {
  const node = el(id);
  if (!node) continue;
  node.addEventListener(node.tagName === 'SELECT' ? 'change' : 'input', () => {
    if (csvDirty) {
      renderQueue();
      return;
    }
    if (parsedItems.length) {
      parsedItems = applySharedHeaderToBatch(parsedItems, readSharedHeader(), getTemplate(activeTemplateId), MOCRA_RULES, US_TEMPLATES.templates);
      renderQueue();
    }
  });
}

el('csvInput')?.addEventListener('input', () => {
  csvDirty = true;
  renderQueue();
});
el('btnParseCsv')?.addEventListener('click', runFullParse);
el('btnDownloadSampleCsv')?.addEventListener('click', () => {
  downloadCsvText(el('csvInput').value, `mocralabel-${activePackId}.csv`);
});
el('fileUploadCsv')?.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    el('csvInput').value = String(reader.result || '');
    runFullParse();
  };
  reader.readAsText(file);
});
el('btnExportBatchPdf')?.addEventListener('click', () => {
  if (csvDirty || !parsedItems.length || parsedItems.some((x) => !x.ready)) return;
  const tpl = getTemplate(activeTemplateId);
  const bytes = generateBatchSheetPdf(parsedItems, tpl);
  downloadPdfBytes(bytes, `mocralabel-batch-${tpl.id}-${parsedItems.length}skus.pdf`);
});

loadPack(activePackId);
