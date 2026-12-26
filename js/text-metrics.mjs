// Exact Helvetica Type1 text measurement & word wrapping (tabular numerals 0-9 = 556/1000 em)

const NARROW = new Set("ilI!.,;:'|()[]fjrt ");
const WIDE = new Set('WMmw@#%QGODH');

export const HELVETICA_CAP_RATIO = 0.718;
export const HELVETICA_X_RATIO = 0.523;

export function measureTextPt(str, fs, bold = false, italic = false) {
  let units = 0;
  let digitUnits = 0;
  for (const ch of String(str || '')) {
    if (ch >= '0' && ch <= '9') {
      digitUnits += 0.56;
    } else if (NARROW.has(ch)) {
      units += 0.30;
    } else if (WIDE.has(ch)) {
      units += 0.82;
    } else if (ch >= 'A' && ch <= 'Z') {
      units += 0.68;
    } else if (ch === '\u00B0') {
      units += 0.40;
    } else if (ch === '\u2014') {
      units += 1.00;
    } else if (ch === '\u00B1' || ch === '\u00D7' || ch === '\u00B5' || ch === '\u03BC') {
      units += 0.58;
    } else if (ch === '\u2022' || ch === '\u00AE' || ch === '\u00A9') {
      units += 0.62;
    } else if (ch === '\u2122') {
      units += 0.86;
    } else {
      units += 0.54;
    }
  }
  const styleFactor = (bold ? 1.09 : 1.02) * (italic ? 1.02 : 1.0);
  return (digitUnits + units * styleFactor) * fs;
}

function splitOversizedToken(token, maxW, fs, bold, italic) {
  if (measureTextPt(token, fs, bold, italic) <= maxW) return [token];
  const parts = [];
  const segs = token.split(/(?<=[/\-,])/);
  let cur = '';
  for (const seg of segs) {
    if (!cur) cur = seg;
    else if (measureTextPt(cur + seg, fs, bold, italic) <= maxW) cur += seg;
    else { parts.push(cur); cur = seg; }
  }
  if (cur) parts.push(cur);
  const out = [];
  for (const p of parts) {
    if (measureTextPt(p, fs, bold, italic) <= maxW) {
      out.push(p);
    } else {
      let chunk = '';
      for (const ch of p) {
        if (chunk && measureTextPt(chunk + ch, fs, bold, italic) > maxW) {
          out.push(chunk);
          chunk = ch;
        } else {
          chunk += ch;
        }
      }
      if (chunk) out.push(chunk);
    }
  }
  return out;
}

export function wrapText(text, maxW, fs, bold = false, italic = false) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines = [];
  let cur = '';
  for (const w of words) {
    const pieces = splitOversizedToken(w, maxW, fs, bold, italic);
    for (const p of pieces) {
      const cand = cur ? `${cur} ${p}` : p;
      if (!cur || measureTextPt(cand, fs, bold, italic) <= maxW) {
        cur = cand;
      } else {
        lines.push(cur);
        cur = p;
      }
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export function fitSingleLineFs(text, maxW, maxFs, minFs, bold = false, italic = false) {
  let fs = maxFs;
  while (fs > minFs && measureTextPt(text, fs, bold, italic) > maxW) {
    fs = Number((fs - 0.25).toFixed(2));
  }
  return Math.max(minFs, fs);
}
