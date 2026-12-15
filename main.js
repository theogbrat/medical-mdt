import { sb, rpc, run, configured, uploadPortrait } from './api.js?v=3';
import { S, can, canAny, loadAccount, loadCore, savePrefs, portrait } from './state.js?v=3';
import { esc, $, $$, seal, modal, closeAllDialogs, toast, avatar } from './ui.js?v=3';
import * as auth from './auth.js?v=3';
import { setHooks, track, clearTimers } from './bus.js?v=3';
import { viewDashboard } from './v-dashboard.js?v=3';
import { viewDirectory, viewProfile } from './v-personnel.js?v=3';
import { viewAnnouncements } from './v-announcements.js?v=3';
import { viewAdmin } from './v-admin.js?v=3';
import { viewAccount } from './v-account.js?v=3';
import { viewPatients, viewPatient } from './v-patients.js?v=3';
import { viewWards } from './v-wards.js?v=3';
import { viewDispatch } from './v-dispatch.js?v=3';
import { viewRoster } from './v-roster.js?v=3';

let currentUid = null, entering = false, idleT = null, shellUp = false, pendingBadge = 0, callBadge = 0;

function applyTheme(t) { document.documentElement.dataset.theme = t === 'dark' ? 'dark' : 'light'; try { localStorage.setItem('mdt-theme', t); } catch (e) { /* cosmetic */ } }
function applyAnim(on) { document.documentElement.dataset.anim = on ? 'on' : 'off'; }
try { applyTheme(localStorage.getItem('mdt-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')); } catch (e) { /* ignore */ }

/* ---------------- boot ---------------- */
async function boot() {
  if (!configured) return auth.setupNeeded();
  sb.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') { auth.showRecovery(); return; }
    if (event === 'SIGNED_OUT') { teardown(); auth.showLogin(sessionStorage.getItem('mdt-note') || ''); sessionStorage.removeItem('mdt-note'); return; }
    if (event === 'SIGNED_IN' && session && session.user.id !== currentUid && !entering) setTimeout(enter, 0);
  });
  const { data } = await sb.auth.getSession();
  if (!data.session) return auth.showLogin();
  if (!new URLSearchParams(location.search).get('code')) setTimeout(() => { if (!currentUid && !entering) enter(); }, 50);
}

function teardown() {  currentUid = null; shellUp = false; clearTimers(); closeAllDialogs(); clearTimeout(idleT); Object.assign(S, { account: null, me: null, perms: [], owner: false }); }

async function enter() {
  entering = true;
  try {
    const { data: u } = await sb.auth.getUser(); if (!u || !u.user) { entering = false; return auth.showLogin(); }
    const uid = u.user.id;
    const acct = await loadAccount(uid);
    if (!acct) { entering = false; return auth.fatal('This sign-in has no account here. Ask a member of staff for an invitation.'); }
    if (acct.status !== 'active') { currentUid = uid; entering = false; return auth.showStatus(acct); }
    const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal && aal.nextLevel === 'aal2' && aal.currentLevel !== 'aal2') { await auth.showMfa(); entering = false; return enter(); }
    await loadCore();
    if (!S.me || !['active', 'on_leave'].includes(S.me.employment_status)) { currentUid = uid; entering = false; return auth.showNoProfile(); }
    if (!S.me.onboarded) { await auth.showOnboarding(S.me, uploadPortrait); await loadCore(); }
    currentUid = uid;
    applyTheme(S.prefs.theme || document.documentElement.dataset.theme); applyAnim(S.prefs.animations !== false && (S.settings.features || {}).animations !== false);
    document.title = S.branding.short || S.branding.name;
    if (!sessionStorage.getItem('mdt-logged')) { sessionStorage.setItem('mdt-logged', '1'); rpc('log_event', { act: 'auth.login' }).catch(() => {}); }
    if (can('recruitment.approve') && can('users.view')) { try { pendingBadge = (await run(sb.from('accounts').select('id').eq('status', 'pending'))).length; } catch (e) { pendingBadge = 0; } } else pendingBadge = 0;
    startIdle(); buildShell(); entering = false; route();
  } catch (e) { entering = false; auth.fatal(e.message || 'Could not start.'); }
}

function startIdle() {
  const mins = Math.max(5, +((S.settings.security || {}).idle_minutes) || 30);
  const reset = () => { clearTimeout(idleT); idleT = setTimeout(async () => { sessionStorage.setItem('mdt-note', 'You were signed out after a period of inactivity.'); await sb.auth.signOut(); }, mins * 60000); };
  ['click', 'keydown', 'mousemove', 'touchstart'].forEach((ev) => window.addEventListener(ev, reset, { passive: true })); reset();
}

/* ---------------- shell ---------------- */
const NAV = () => [
  { r: 'dashboard', i: '🏛', l: 'Dashboard', show: true },
  { r: 'personnel', i: '👥', l: 'Personnel', show: true },
  { r: 'patients', i: '🩺', l: 'Patients', show: can('patients.view') },
  { r: 'wards', i: '🛏', l: 'Wards', show: can('wards.view') },
  { r: 'dispatch', i: '🚨', l: 'Emergency calls', show: can('dispatch.view'), badge: callBadge },
  { r: 'roster', i: '🗓', l: 'Duty roster', show: true },
  { r: 'announcements', i: '📜', l: 'Announcements', show: true },
  { r: 'admin', i: '⚙️', l: 'Administration', show: canAny('settings.view', 'settings.admin', 'ranks.view', 'ranks.admin', 'departments.admin', 'users.view', 'recruitment.view', 'audit.view'), badge: pendingBadge },
  { r: 'account', i: '🪪', l: 'My account', show: true },
].filter((x) => x.show);

function buildShell() {
  const b = S.branding, collapsed = S.prefs.collapsed ? 'collapsed' : '';
  $('#app').innerHTML = `<div class="shell ${collapsed}" id="shell">
  <aside class="side" id="side" aria-label="Main navigation"><div class="brand">${seal('n')}<div><b>${esc(b.short || b.name)}</b><small>${esc(b.motto || '')}</small></div></div>
    <nav class="nav" id="nav"></nav>
    <div class="foot"><div class="who" style="margin-bottom:.5rem">Signed in as<br><b style="color:var(--m-side-ink)">${esc(S.me.character_name)}</b></div><button class="btn ghost sm" id="signout">Sign out</button></div></aside>
  <div class="main"><header class="topbar"><button class="iconbtn" id="burger" aria-label="Toggle navigation">☰</button>
    <button class="search" id="searchbtn" aria-label="Search"><span>🔎</span><span>Search staff, pages…</span><kbd>Ctrl K</kbd></button><span style="flex:1"></span>
    <button class="iconbtn" id="helpbtn" aria-label="Keyboard shortcuts" title="Keyboard shortcuts">?</button>
    <button class="iconbtn" id="themebtn" aria-label="Switch light or dark mode" title="Light or dark mode">🌗</button></header>
    <div class="content" id="content" tabindex="-1"></div></div></div>`;
  shellUp = true; drawNav();
  $('#signout').onclick = signOut;
  $('#burger').onclick = () => { const sh = $('#shell'); if (matchMedia('(max-width:860px)').matches) sh.classList.toggle('open'); else { sh.classList.toggle('collapsed'); savePrefs({ collapsed: sh.classList.contains('collapsed') }); } };
  $('#themebtn').onclick = () => { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; applyTheme(t); savePrefs({ theme: t }); };
  $('#searchbtn').onclick = openSearch; $('#helpbtn').onclick = openHelp;
  $('#nav').addEventListener('click', () => $('#shell').classList.remove('open'));
}
function drawNav() {
  const cur = (location.hash.split('/')[1] || 'dashboard');
  $('#nav').innerHTML = NAV().map((n) => `<a href="#/${n.r}" class="${cur === n.r ? 'on' : ''}" ${cur === n.r ? 'aria-current="page"' : ''}><span class="ico">${n.i}</span><span class="lbl">${esc(n.l)}</span>${n.badge ? `<span class="badge" aria-label="${n.badge} waiting">${n.badge}</span>` : ''}</a>`).join('');
}
async function signOut() { try { await rpc('log_event', { act: 'auth.logout' }); } catch (e) { /* ignore */ } sessionStorage.removeItem('mdt-logged'); await sb.auth.signOut(); }

/* ---------------- router ---------------- */
const ROUTES = {
  dashboard: () => viewDashboard(), personnel: (a) => (a[0] ? viewProfile(a[0]) : viewDirectory()),
  patients: (a) => (a[0] ? viewPatient(a[0]) : viewPatients()), wards: () => viewWards(), dispatch: () => viewDispatch(), roster: () => viewRoster(),
  announcements: () => viewAnnouncements(), admin: (a) => viewAdmin(a[0]), account: () => viewAccount(),
};
let routeN = 0;
async function refreshCalls() {
  if (!can('dispatch.view')) return;
  try { const n = (await run(sb.from('dispatch_calls').select('id').eq('status', 'open'))).length; if (n !== callBadge) { callBadge = n; drawNav(); } } catch (e) { /* badge is optional */ }
}
async function route() {
  if (!shellUp || !S.me) return;
  const parts = location.hash.replace(/^#\/?/, '').split('/'); const name = parts[0] || 'dashboard';
  if (!location.hash) { history.replaceState(null, '', '#/dashboard'); }
  clearTimers(); drawNav(); refreshCalls();
  const el = $('#content'); const n = ++routeN;
  el.innerHTML = '<div class="skeleton" style="height:140px" aria-busy="true"></div>';
  try {
    const view = await (ROUTES[name] || ROUTES.dashboard)(parts.slice(1));
    if (n !== routeN) return;
    el.innerHTML = view.html; if (view.after) view.after(el); el.focus({ preventScroll: true }); window.scrollTo(0, 0);
  } catch (e) { if (n === routeN) el.innerHTML = `<div class="card"><h2>That did not load</h2><div class="msg err">${esc(e.message)}</div><button class="btn" id="retry">Try again</button></div>`, $('#retry').onclick = route; }
}
window.addEventListener('hashchange', route);
const refresh = async () => { await loadCore(); drawNav(); route(); };
const reloadCore = async () => { await loadCore(); drawNav(); };
setHooks({ route, refresh, reloadCore });

/* ---------------- search palette and shortcuts ---------------- */
function openSearch() {
  const pages = NAV().map((n) => ({ t: n.l, s: 'Page', h: `#/${n.r}`, i: n.i }));
  const staff = S.people.filter((p) => ['active', 'on_leave', 'suspended'].includes(p.employment_status)).map((p) => ({ t: p.character_name, s: `Staff ${p.personnel_number}`, h: `#/personnel/${p.id}`, i: '👤' }));
  const depts = S.departments.filter((d) => !d.archived).map((d) => ({ t: d.name, s: 'Department', h: `#/personnel?dept=${d.id}`, i: d.icon }));
  const all = [...pages, ...staff, ...depts];
  const m = modal(`<div class="palette"><input type="search" id="q" placeholder="Search staff, pages, departments…" aria-label="Search" autocomplete="off"><ul id="res"></ul></div>`, { label: 'Search' });
  let sel = 0, list = [];
  const draw = () => { const q = $('#q', m.el).value.toLowerCase().trim(); list = (q ? all.filter((x) => (x.t + ' ' + x.s).toLowerCase().includes(q)) : all.slice(0, 8)).slice(0, 12);
    sel = Math.min(sel, Math.max(0, list.length - 1));
    $('#res', m.el).innerHTML = list.length ? list.map((x, i) => `<li><a href="${esc(x.h)}" class="${i === sel ? 'sel' : ''}"><span>${x.i}</span><span><b>${esc(x.t)}</b> <small class="muted">${esc(x.s)}</small></span></a></li>`).join('') : '<li class="empty">Nothing found.</li>'; };
  $('#q', m.el).addEventListener('input', () => { sel = 0; draw(); });
  m.el.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown') { sel = Math.min(sel + 1, list.length - 1); draw(); e.preventDefault(); } if (e.key === 'ArrowUp') { sel = Math.max(sel - 1, 0); draw(); e.preventDefault(); } if (e.key === 'Enter' && list[sel]) { location.hash = list[sel].h; m.close(); } });
  m.el.addEventListener('click', (e) => { if (e.target.closest('a')) m.close(); }); draw();
}
function openHelp() {
  modal(`<h2>Keyboard shortcuts</h2><table><tbody>
   <tr><td><kbd>Ctrl</kbd> <kbd>K</kbd> or <kbd>/</kbd></td><td>Search</td></tr><tr><td><kbd>g</kbd> then <kbd>d</kbd></td><td>Dashboard</td></tr>
   <tr><td><kbd>g</kbd> then <kbd>p</kbd></td><td>Personnel</td></tr><tr><td><kbd>g</kbd> then <kbd>a</kbd></td><td>Announcements</td></tr>
   <tr><td><kbd>g</kbd> then <kbd>t</kbd></td><td>Patients</td></tr><tr><td><kbd>g</kbd> then <kbd>w</kbd></td><td>Wards</td></tr><tr><td><kbd>g</kbd> then <kbd>e</kbd></td><td>Emergency calls</td></tr><tr><td><kbd>g</kbd> then <kbd>r</kbd></td><td>Duty roster</td></tr><tr><td><kbd>g</kbd> then <kbd>m</kbd></td><td>Administration</td></tr><tr><td><kbd>c</kbd></td><td>Clock in or out (on the dashboard)</td></tr>
   <tr><td><kbd>?</kbd></td><td>This list</td></tr><tr><td><kbd>Esc</kbd></td><td>Close a window</td></tr></tbody></table><div class="row end"><button class="btn" data-close>Close</button></div>`, { label: 'Keyboard shortcuts' })
    .el.addEventListener('click', (e) => { if (e.target.dataset.close !== undefined) closeAllDialogs(); });
}
let gPending = false;
window.addEventListener('keydown', (e) => {
  if (!shellUp || e.metaKey && e.key !== 'k') return;
  const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target.tagName || '')) || e.target.isContentEditable;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); return; }
  if (typing || e.ctrlKey || e.altKey || document.querySelector('.scrim')) return;
  if (e.key === '/') { e.preventDefault(); openSearch(); return; }
  if (e.key === '?') { openHelp(); return; }
  if (gPending) { gPending = false; const m = { d: 'dashboard', p: 'personnel', a: 'announcements', m: 'admin', u: 'account', t: 'patients', w: 'wards', e: 'dispatch', r: 'roster' }[e.key]; if (m && NAV().some((n) => n.r === m)) location.hash = '#/' + m; return; }
  if (e.key === 'g') { gPending = true; setTimeout(() => { gPending = false; }, 1200); }
  if (e.key === 'c') { const b = $('#clockbtn'); if (b) b.click(); }
});

boot();
