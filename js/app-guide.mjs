// Interactive offline Regulatory Guide controller (/fda-cosmetic-guide/)
import { MOCRA_RULES } from './data-bundle.mjs';
import { scanCosmeticClaims } from './claims-scanner.mjs';
import { HELVETICA_CAP_RATIO } from './text-metrics.mjs';

const el = (id) => document.getElementById(id);

function renderPdpTiers() {
  const tbody = el('pdpTierTbody');
  if (!tbody) return;
  tbody.textContent = '';
  const labels = ['<= 5 sq in', '> 5 to 25 sq in', '> 25 to 100 sq in', '> 100 to 400 sq in', '> 400 sq in'];
  (MOCRA_RULES.pdpTypeSizeTiers701_13i || []).forEach((t, idx) => {
    const tr = document.createElement('tr');
    const minFs = Math.max(6.5, Math.ceil((t.minHeightPt / HELVETICA_CAP_RATIO) * 10) / 10 + 0.1).toFixed(1);
    const cells = [
      labels[idx] || '',
      `${t.fractionLabel} (${t.minHeightPt.toFixed(2)} pt)`,
      `>= ${minFs} pt Bold ALL CAPS`,
      t.bottom30Required ? 'MANDATORY (bottom 30% of PDP)' : 'Waived on PDP <= 5 sq in',
      'INCI: >=1/16" (>=12 sq in) or >=1/32" (<12 sq in per 701.3(p)) | Part 740 Warnings: ALWAYS >=1/16" Bold (740.2(a))'
    ];
    for (const c of cells) {
      const td = document.createElement('td');
      td.textContent = c;
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  });
}

function renderDyes(filter = '') {
  const tbody = el('dyeTbody');
  const badge = el('dyeCount');
  if (!tbody) return;
  const q = String(filter || '').trim().toLowerCase();
  const all = MOCRA_RULES.nonAdoptedDyes701_3 || [];
  const rows = q ? all.filter((d) => d.toLowerCase().includes(q)) : all;
  if (badge) badge.textContent = `${rows.length} / ${all.length}`;
  tbody.textContent = '';
  rows.forEach((name, idx) => {
    const tr = document.createElement('tr');
    const c1 = document.createElement('td'); c1.textContent = String(idx + 1);
    const c2 = document.createElement('td'); c2.textContent = name;
    const c3 = document.createElement('td'); c3.textContent = '21 CFR § 701.3(c)(2)(i)(a) — Not Adopted';
    tr.append(c1, c2, c3);
    tbody.appendChild(tr);
  });
}

function renderEstablishedNames() {
  const tbody = el('estTbody');
  if (!tbody) return;
  tbody.textContent = '';
  for (const item of MOCRA_RULES.establishedNames701_30 || []) {
    const tr = document.createElement('tr');
    const c1 = document.createElement('td'); c1.textContent = item.established;
    const c2 = document.createElement('td'); c2.textContent = item.chemical;
    const c3 = document.createElement('td'); c3.textContent = item.formula;
    tr.append(c1, c2, c3);
    tbody.appendChild(tr);
  }
}

function renderPart740Cards() {
  const host = el('part740List');
  if (!host) return;
  host.textContent = '';
  const w = MOCRA_RULES.part740Warnings || {};
  const entries = [
    { head: w['740.10'].citation, tag: 'PDP MANDATORY', text: w['740.10'].text },
    { head: w['740.11a'].citation, tag: 'AEROSOL', text: w['740.11a'].baseText },
    { head: w['740.11b'].citation, tag: 'PROPELLANT', text: w['740.11b'].text },
    { head: w['740.12'].citation, tag: 'HYGIENE BANNED', text: w['740.12'].textWithPropellant },
    { head: w['740.17'].citation, tag: 'FOAMING BATH', text: w['740.17'].textStandard },
    { head: w['740.19'].citation, tag: 'TANNING / DHA', text: w['740.19'].text },
    { head: w['361a'].citation, tag: 'COAL-TAR DYE (ACTIVE)', text: w['361a'].text },
    { head: w['740.18'].citation, tag: 'STAYED 47 FR 7829', text: w['740.18'].note, warn: true }
  ];
  for (const e of entries) {
    const card = document.createElement('div');
    card.className = 'guide-card';
    const h3 = document.createElement('h3'); h3.textContent = e.head;
    const b = document.createElement('span'); b.className = `badge ${e.warn ? 'warn' : 'neutral'}`; b.textContent = e.tag;
    const p = document.createElement('p'); p.textContent = e.text;
    card.append(h3, b, p);
    host.appendChild(card);
  }
}

function runClaimTester() {
  const txt = el('claimTesterInput')?.value || '';
  const is74012 = Boolean(el('claimTester74012')?.checked);
  const out = el('claimTesterResult');
  if (!out) return;
  out.classList.remove('warn-banner', 'danger-banner');
  if (!txt.trim()) {
    out.textContent = 'Enter text above to test cosmetic vs OTC drug claim boundaries.';
    return;
  }
  const res = scanCosmeticClaims({ marketingClaims: txt, warn740_12: is74012 });
  if (!res.passed) {
    out.classList.add('danger-banner');
    out.textContent = `BLOCKED (${res.errors.length}): ${res.errors.join(' | ')}`;
  } else if (res.warnings.length) {
    out.classList.add('warn-banner');
    out.textContent = `PASS WITH ADVISORY: ${res.warnings.join(' | ')}`;
  } else {
    out.textContent = 'PASS: Lawful cosmetic appearance language (0 unapproved OTC drug claims detected).';
  }
}

el('dyeSearch')?.addEventListener('input', (e) => renderDyes(e.target.value));
el('claimTesterInput')?.addEventListener('input', runClaimTester);
el('claimTester74012')?.addEventListener('change', runClaimTester);

renderPdpTiers();
renderDyes('');
renderEstablishedNames();
renderPart740Cards();
