// Small UI helpers shared by every view.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const nl2br = (s) => esc(s).replace(/\n/g, '<br>');
export const safeColor = (c, d = '#b8923a') => (/^#[0-9a-fA-F]{6}$/.test(c || '') ? c : d);

export function fmtDate(d) { return d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '-'; }
export function fmtDT(d) { return d ? new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-'; }
export function fmtDur(ms) {
  ms = Math.max(0, ms); const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m ${String(s % 60).padStart(2, '0')}s`;
}
export function ago(d) {
  const s = (Date.now() - new Date(d).getTime()) / 1000;
  if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago';
  if (s < 86400) return Math.floor(s / 3600) + ' h ago'; if (s < 2592000) return Math.floor(s / 86400) + ' d ago';
  return fmtDate(d);
}
export const initials = (n) => String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');

export function toast(msg, err = false) {
  const t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg;
  $('#toasts').appendChild(t); setTimeout(() => t.remove(), err ? 6500 : 3800);
}

let openDialogs = [];
export function modal(html, { wide = false, label = 'Dialog' } = {}) {
  const scrim = document.createElement('div'); scrim.className = 'scrim';
  scrim.innerHTML = `<div class="dialog ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(label)}">${html}</div>`;
  const prev = document.activeElement;
  const close = () => { scrim.remove(); openDialogs = openDialogs.filter((x) => x !== close); prev && prev.focus && prev.focus(); };
  scrim.addEventListener('mousedown', (e) => { if (e.target === scrim) close(); });
  scrim.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
  document.body.appendChild(scrim); openDialogs.push(close);
  const first = $('input:not([type=hidden]), select, textarea, button', scrim); first && first.focus();
  return { el: scrim.firstElementChild, scrim, close };
}
export const closeAllDialogs = () => [...openDialogs].forEach((c) => c());

export function confirmDialog(title, text, okLabel = 'Confirm', danger = false) {
  return new Promise((res) => {
    const m = modal(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="row end"><button class="btn ghost" data-x="no">Cancel</button><button class="btn ${danger ? 'danger' : ''}" data-x="yes">${esc(okLabel)}</button></div>`, { label: title });
    m.el.addEventListener('click', (e) => { const b = e.target.closest('[data-x]'); if (!b) return; m.close(); res(b.dataset.x === 'yes'); });
    m.scrim.addEventListener('mousedown', (e) => { if (e.target === m.scrim) res(false); });
  });
}

/* ---------- artwork (original line drawings) ---------- */
export function seal(id = 's') {
  return `<svg viewBox="0 0 120 120" role="img" aria-label="Medical Department seal" xmlns="http://www.w3.org/2000/svg">
  <defs><path id="ring-${id}" d="M60 60 m-50 0 a50 50 0 1 1 100 0 a50 50 0 1 1 -100 0"/></defs>
  <circle cx="60" cy="60" r="58" fill="none" stroke="currentColor" stroke-width="2.5"/>
  <circle cx="60" cy="60" r="35" fill="none" stroke="currentColor" stroke-width="1.2"/>
  <circle cx="60" cy="60" r="37.5" fill="none" stroke="currentColor" stroke-width=".6" stroke-dasharray="1.5 2.5"/>
  <g class="seal-ring"><text font-family="Playfair Display, serif" font-size="9.2" font-weight="700" letter-spacing="2.2" fill="currentColor">
    <textPath href="#ring-${id}" startOffset="0">MEDICAL DEPARTMENT · SANATIO ET CURA · MDCCCXCI · </textPath></text></g>
  <g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
    <path d="M60 34v50" stroke-width="3"/><path d="M60 82c-11-5 11-9 0-14s11-9 0-14s11-8 0-13" stroke-width="2.4"/>
    <circle cx="60" cy="37" r="2.2" fill="currentColor" stroke="none"/>
    <path d="M46 88c8 4 22 4 28 0M43 84c3 6 9 9 17 9s14-3 17-9" stroke-width="1.4"/>
  </g>
  <path class="glow" d="M60 22l1.8 5.2 5.2 1.8-5.2 1.8-1.8 5.2-1.8-5.2-5.2-1.8 5.2-1.8z" fill="currentColor"/></svg>`;
}
export function sprig() {
  let leaves = '';
  const pts = [[100, 250], [102, 215], [98, 180], [101, 145], [97, 110], [100, 75]];
  pts.forEach(([x, y], i) => {
    const s = 1 - i * 0.1;
    leaves += `<g transform="translate(${x} ${y}) rotate(-35) scale(${s})"><path d="M0 0C10-16 40-16 56 0C40 16 10 16 0 0Z"/><path d="M4 0H50" stroke-width=".8"/><path d="M14 -5l8 5M14 5l8-5M28 -6l8 6M28 6l8-6" stroke-width=".6"/></g>
      <g transform="translate(${x} ${y - 10}) rotate(215) scale(${s})"><path d="M0 0C10-16 40-16 56 0C40 16 10 16 0 0Z"/><path d="M4 0H50" stroke-width=".8"/><path d="M14 -5l8 5M14 5l8-5M28 -6l8 6M28 6l8-6" stroke-width=".6"/></g>`;
  });
  return `<svg viewBox="0 0 200 300" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M100 290C96 220 108 140 100 50"/><path d="M100 50c-4-14 2-26 8-34"/><circle cx="109" cy="14" r="5"/>${leaves}</svg>`;
}
export const flourish = () => `<svg class="flourish" viewBox="0 0 300 14" preserveAspectRatio="xMidYMid meet" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><path d="M10 7h110M180 7h110"/><path d="M120 7c8-8 14 6 30 0 16 6 22-8 30 0"/><circle cx="150" cy="7" r="2.5" fill="currentColor"/></svg>`;
export const emptyArt = () => `<svg viewBox="0 0 120 80" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" aria-hidden="true"><path d="M44 12h32M50 12v22L30 66a6 6 0 0 0 5 9h50a6 6 0 0 0 5-9L70 34V12"/><path d="M38 56h44" stroke-dasharray="2 3"/><circle cx="58" cy="62" r="2"/><circle cx="68" cy="66" r="1.6"/></svg>`;

export function avatar(p, cls = '', url) {
  if (p && p.portrait_path && url) return `<img class="avatar ${cls}" src="${esc(url(p.portrait_path))}" alt="" loading="lazy">`;
  return `<span class="avatar ${cls}" aria-hidden="true">${esc(initials(p ? p.character_name : '?'))}</span>`;
}
