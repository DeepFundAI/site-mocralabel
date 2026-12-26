// Main controller for MoCRALabel Local Workbench (/) — strict CSP connect-src 'none'
import { MOCRA_RULES, US_TEMPLATES, US_PRESETS } from './data-bundle.mjs';
import { computeMocraCompliance, createBlankState } from './mocra-engine.mjs';
import { layoutForTemplate } from './label-layout.mjs';
import { renderLabelSvg } from './label-svg-renderer.mjs';
import { generateLetterProofPdf, generateThermal4x6Pdf } from './pdf-generator.mjs';
import {
  downloadSvgFile, downloadPng300Dpi, downloadPdfBytes, downloadJsonFile,
  sanitizeFilename, parseImportedMocraJson
} from './export-utils.mjs';
import { populateFormFromState, bindFormListeners } from './app-main-form.mjs';

const el = (id) => document.getElementById(id);
const state = Object.assign(createBlankState(), structuredClone(US_PRESETS.presets[0].state));
let activePresetId = US_PRESETS.presets[0].id;
let lastComputed = null;
let lastLayout = null;
let lastSvgObj = null;

function setExportStatus(msg, kind = 'ok') {
  const box = el('exportStatus');
  if (!box) return;
  box.textContent = msg;
  box.classList.remove('hidden', 'warn-banner', 'danger-banner');
  if (kind === 'warn') box.classList.add('warn-banner');
  if (kind === 'danger') box.classList.add('danger-banner');
}

function getTemplate(id) {
  return US_TEMPLATES.templates.find((t) => t.id === id) || US_TEMPLATES.templates[3];
}

function renderPresets() {
  const bar = el('presetBar');
  bar.textContent = '';
  for (const p of US_PRESETS.presets) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `chip${p.id === activePresetId ? ' active' : ''}`;
    btn.dataset.presetId = p.id;
    btn.textContent = p.label;
    btn.title = p.summary;
    btn.addEventListener('click', () => {
      activePresetId = p.id;
      Object.assign(state, createBlankState(), structuredClone(p.state));
      populateFormFromState(state, recomputeAndRender);
      renderPresets();
      recomputeAndRender();
    });
    bar.appendChild(btn);
  }
}

function renderTemplateBar(computed) {
  const bar = el('templateBar');
  bar.textContent = '';
  for (const t of US_TEMPLATES.templates) {
    const probe = computed.valid ? layoutForTemplate(computed, t, []) : { fits: false };
    const btn = document.createElement('button');
    btn.type = 'button';
    const fitCls = computed.valid ? (probe.fits ? ' chip-fit' : ' chip-overflow') : '';
    btn.className = `chip${t.id === state.templateId ? ' active' : ''}${fitCls}`;
    btn.dataset.templateId = t.id;
    btn.textContent = t.shortName + (computed.valid && !probe.fits ? ' (Overflow)' : '');
    btn.addEventListener('click', () => {
      state.templateId = t.id;
      recomputeAndRender();
    });
    bar.appendChild(btn);
  }
}

function renderAuditList(computed, layout) {
  const panel = el('auditPanel');
  panel.textContent = '';
  const ul = document.createElement('ul');
  ul.className = 'alert-list';
  for (const err of computed.errors) {
    const li = document.createElement('li');
    li.className = 'alert-danger';
    li.textContent = `BLOCKED: ${err}`;
    ul.appendChild(li);
  }
  if (computed.valid && !layout.fits) {
    const li = document.createElement('li');
    li.className = 'alert-danger';
    const recs = layout.recommendedTemplates.map((r) => r.name).join(', ') || '4"x6" Thermal Two-Panel';
    li.textContent = `OVERFLOW HARD-BLOCK (+${layout.overflowPt} pt): Content cannot fit this die at statutory 21 CFR 701.13 / 701.3 / 740.2 type floors. Switch to: ${recs}.`;
    ul.appendChild(li);
  }
  for (const w of computed.warnings) {
    const li = document.createElement('li');
    li.className = 'alert-warn';
    li.textContent = `WARNING: ${w}`;
    ul.appendChild(li);
  }
  for (const info of computed.infos) {
    const li = document.createElement('li');
    li.className = 'alert-info';
    li.textContent = info;
    ul.appendChild(li);
  }
  if (!ul.children.length) {
    const li = document.createElement('li');
    li.className = 'alert-info';
    li.textContent = 'All MoCRA § 609, 21 CFR Part 701, Part 740, FPLA dual net quantity, and statutory type-size gates PASSED.';
    ul.appendChild(li);
  }
  panel.appendChild(ul);
}

function recomputeAndRender() {
  const tpl = getTemplate(state.templateId);
  lastComputed = computeMocraCompliance(state, MOCRA_RULES);
  lastLayout = lastComputed.valid
    ? layoutForTemplate(lastComputed, tpl, US_TEMPLATES.templates)
    : { fits: false, mode: 'blocked', overflowPt: 0, panels: [], recommendedTemplates: [] };

  el('pdpSummaryBadge').textContent = `PDP: ${lastComputed.pdp.pdpAreaSqIn} sq in -> ${lastComputed.pdp.tierFraction}`;
  el('inciTotalBadge').textContent = lastComputed.inci.totalPctText;
  el('inciTotalBadge').className = `badge ${lastComputed.inci.mode === 'presorted' || lastComputed.inci.totalBps === 10000 ? 'ok' : 'danger'}`;

  renderTemplateBar(lastComputed);
  const stage = el('svgStage');
  stage.textContent = '';

  const canExport = lastComputed.valid && lastLayout.fits;
  const badge = el('statusBadge');
  if (canExport) {
    badge.textContent = `COMPLIANT · ${lastLayout.mode}`;
    badge.className = 'badge ok';
    const m = lastLayout.metrics || {};
    el('geometrySummary').textContent =
      `Net Qty: ${m.netQtyCapHeightPt} pt cap-ht (${m.netQtyFs}pt Bold) | INCI: ${m.inciPhysicalHeightPt} pt (${m.inciFs}pt) | Part 740 Floor: ${m.warnPhysicalHeightPt} pt Bold`;
    lastSvgObj = renderLabelSvg(lastLayout);
    const parsed = new DOMParser().parseFromString(lastSvgObj.svg, 'image/svg+xml');
    stage.appendChild(document.importNode(parsed.documentElement, true));
  } else {
    lastSvgObj = null;
    badge.textContent = lastComputed.valid ? 'BLOCKED (OVERFLOW)' : 'BLOCKED (COMPLIANCE)';
    badge.className = 'badge danger';
    el('geometrySummary').textContent = 'Exports hard-locked until all compliance or statutory die-fit blockers are cleared.';
    const box = document.createElement('div');
    box.className = 'blocked-stage';
    const st = document.createElement('strong');
    st.textContent = lastComputed.valid ? 'Template Overflow — Statutory Font Floor Protected' : 'Compliance Hard-Block — Stale Preview Cleared';
    const p = document.createElement('p');
    p.textContent = lastComputed.valid
      ? `Cannot fit selected die without shrinking below 21 CFR 701.13/701.3/740.2 legal minimums. Choose a larger die above.`
      : `${lastComputed.errors.length} compliance error(s) detected. Fix highlighted blockers below to unlock preview & exports.`;
    box.append(st, p);
    stage.appendChild(box);
  }

  for (const id of ['btnExportLetterPdf', 'btnExportThermalPdf', 'btnExportSvg', 'btnExportPng', 'btnExportJson']) {
    if (el(id)) el(id).disabled = !canExport;
  }
  renderAuditList(lastComputed, lastLayout);
}

el('btnExportLetterPdf')?.addEventListener('click', () => {
  const tpl = getTemplate(state.templateId);
  const bytes = generateLetterProofPdf(lastComputed, lastLayout, tpl);
  downloadPdfBytes(bytes, `${sanitizeFilename(state.productName)}-letter-proof.pdf`);
  setExportStatus('Downloaded 1:1 US Letter Proof PDF with 6-in / 150-mm ruler & MoCRA audit.');
});

el('btnExportThermalPdf')?.addEventListener('click', () => {
  const thermalTpl = getTemplate('thermal-4x6');
  const tLayout = layoutForTemplate(lastComputed, thermalTpl, US_TEMPLATES.templates);
  if (!tLayout.fits) return setExportStatus('Content overflows 4"x6" thermal roll at statutory font floors.', 'danger');
  const bytes = generateThermal4x6Pdf(lastComputed, tLayout, thermalTpl);
  downloadPdfBytes(bytes, `${sanitizeFilename(state.productName)}-thermal-4x6.pdf`);
  setExportStatus(`Downloaded 4"x6" Thermal Roll PDF (${tLayout.panels.length} panel page(s)).`);
});

el('btnExportSvg')?.addEventListener('click', () => {
  downloadSvgFile(lastSvgObj.svg, `${sanitizeFilename(state.productName)}.svg`);
  setExportStatus('Downloaded pure vector SVG.');
});

el('btnExportPng')?.addEventListener('click', async () => {
  await downloadPng300Dpi(lastSvgObj.svg, lastSvgObj.widthPt, lastSvgObj.heightPt, `${sanitizeFilename(state.productName)}-300dpi.png`);
  setExportStatus('Downloaded 300 DPI pure-white PNG.');
});

el('btnExportJson')?.addEventListener('click', () => {
  downloadJsonFile({ format: 'mocralabel-local-v1', exportedAt: new Date().toISOString(), state }, `${sanitizeFilename(state.productName)}-backup.json`);
  setExportStatus('Saved offline JSON backup.');
});

el('fileImportJson')?.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = parseImportedMocraJson(String(reader.result || ''), US_TEMPLATES);
      activePresetId = '';
      Object.assign(state, createBlankState(), parsed.state);
      populateFormFromState(state, recomputeAndRender);
      renderPresets();
      recomputeAndRender();
      setExportStatus('Restored label state from JSON backup.');
    } catch (err) {
      setExportStatus(err.message, 'danger');
    }
  };
  reader.readAsText(file);
});

renderPresets();
populateFormFromState(state, recomputeAndRender);
bindFormListeners(state, recomputeAndRender);
recomputeAndRender();
