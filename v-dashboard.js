import { sb, rpc, run } from './api.js?v=3';
import { S, can, rankById, deptsOf, person, portrait } from './state.js?v=3';
import { esc, $, $$, nl2br, fmtDur, ago, fmtDT, avatar, toast, modal, closeAllDialogs, emptyArt, safeColor, flourish } from './ui.js?v=3';
import { track, route, refresh } from './bus.js?v=3';
import { savePrefs } from './state.js?v=3';

const WIDGETS = [['duty', 'Duty and clock'], ['onduty', 'Personnel on duty'], ['announce', 'Announcements'], ['approvals', 'Pending approvals'], ['activity', 'Recent activity'], ['calls', 'Emergency calls'], ['actions', 'Quick actions']];
const PUBLIC_KINDS = ['recruitment', 'promotion', 'demotion', 'transfer', 'commendation', 'qualification'];
const KIND = { recruitment: 'joined', promotion: 'was promoted', demotion: 'changed rank', transfer: 'was assigned', commendation: 'was commended', qualification: 'earned a qualification' };

export const rankBadge = (r) => r ? `<span class="pill rank" style="--rc:${safeColor(r.color)}" title="${esc(r.description)}">${esc(r.insignia)} ${esc(r.name)}</span>` : '<span class="pill">No rank</span>';

export async function viewDashboard() {
  const me = S.me, hidden = new Set(S.prefs.hidden || []);
  const [open, onduty, anns, reads, hist, mine] = await Promise.all([
    run(sb.from('duty_sessions').select('*').eq('personnel_id', me.id).is('ended_at', null)),
    run(sb.from('duty_sessions').select('*').is('ended_at', null)),
    run(sb.from('announcements').select('*').order('pinned', { ascending: false }).order('created_at', { ascending: false }).limit(15)),
    run(sb.from('announcement_reads').select('announcement_id').eq('personnel_id', me.id)),
    run(sb.from('personnel_history').select('*').in('kind', PUBLIC_KINDS).order('id', { ascending: false }).limit(10)),
    run(sb.from('duty_sessions').select('*').eq('personnel_id', me.id).order('started_at', { ascending: false }).limit(50)),
  ]);
  const session = open[0] || null, readSet = new Set(reads.map((r) => r.announcement_id));
  const calls = can('dispatch.view') ? await run(sb.from('dispatch_calls').select('*').eq('status', 'open').order('created_at')) : [];
  let pending = 0; if (can('recruitment.approve') && can('users.view')) pending = (await run(sb.from('accounts').select('id').eq('status', 'pending'))).length;
  const weekMs = mine.filter((s) => new Date(s.started_at) > Date.now() - 7 * 864e5).reduce((a, s) => a + ((s.ended_at ? new Date(s.ended_at) : new Date()) - new Date(s.started_at)), 0);
  const rank = rankById(me.rank_id), depts = deptsOf(me.id);
  const visibleAnns = anns.filter((a) => !a.archived).slice(0, 5);
  const on = onduty.map((s) => ({ s, p: person(s.personnel_id) })).filter((x) => x.p);

  const welcome = `<section class="card"><div class="row" style="gap:1rem">${avatar(me, 'lg', () => portrait(me))}
    <div style="flex:1;min-width:200px"><p class="muted small" style="margin:0">Welcome back</p><h1 style="margin:0">${esc(me.character_name)}</h1>
    <div class="row" style="margin-top:.4rem">${rankBadge(rank)}${depts.map((d) => `<span class="pill">${esc(d.icon)} ${esc(d.name)}</span>`).join('')}<span class="pill">${esc(me.personnel_number)}</span></div></div></div></section>`;

  const dutyW = `<section class="card" data-w="duty"><h2><span class="ico">⏱</span>Duty</h2>
    ${session ? `<p>On duty since <b>${esc(fmtDT(session.started_at))}</b></p><p style="font-size:2rem;font-family:var(--m-serif);margin:.2rem 0" id="dutytimer" data-start="${esc(session.started_at)}">${fmtDur(Date.now() - new Date(session.started_at))}</p>
      <label class="field" style="max-width:260px"><span>Your status</span><select id="dstatus">${['available', 'busy', 'unavailable'].map((x) => `<option value="${x}" ${me.duty_status === x ? 'selected' : ''}>${x[0].toUpperCase() + x.slice(1)}</option>`).join('')}</select></label>
      <button class="btn danger" id="clockbtn" data-act="out">Clock out <kbd>c</kbd></button>`
    : `<p class="muted">You are off duty.</p><button class="btn" id="clockbtn" data-act="in">Clock in <kbd>c</kbd></button>`}
    <p class="small muted" style="margin-top:.8rem">Time on duty in the last 7 days: <b>${fmtDur(weekMs)}</b></p></section>`;

  const ondutyW = `<section class="card" data-w="onduty"><h2><span class="ico">🩺</span>Personnel on duty <span class="pill">${on.length}</span></h2>
    ${on.length ? `<div class="people">${on.map(({ s, p }) => `<a class="person" href="#/personnel/${p.id}">${avatar(p, 'sm', () => portrait(p))}<div><b>${esc(p.character_name)}</b><small><span class="dutydot ${esc(p.duty_status)}"></span> ${esc(p.duty_status)} · ${esc(fmtDur(Date.now() - new Date(s.started_at)))}</small></div></a>`).join('')}</div>`
    : `<div class="empty">${emptyArt()}Nobody is on duty at the moment.</div>`}</section>`;

  const annW = `<section class="card" data-w="announce"><h2><span class="ico">📜</span>Announcements</h2>
    ${visibleAnns.length ? visibleAnns.map((a) => `<article class="ann ${esc(a.priority)}"><h3>${a.pinned ? '📌 ' : ''}${esc(a.title)} ${a.priority !== 'normal' ? `<span class="pill ${a.priority === 'emergency' ? 'bad' : 'warn'}">${esc(a.priority)}</span>` : ''}</h3>
      <small class="muted">${esc(a.author_name)} · ${esc(ago(a.created_at))}</small><div class="body">${nl2br(a.body)}</div>
      ${readSet.has(a.id) ? '<small class="muted">✓ Acknowledged</small>' : `<button class="btn sm ghost" data-ack="${a.id}" style="margin-top:.4rem">Acknowledge</button>`}</article>`).join('') + '<a href="#/announcements">All announcements →</a>'
    : `<div class="empty">${emptyArt()}No announcements.${can('announcements.create') ? ' <a href="#/announcements">Post one</a>.' : ''}</div>`}</section>`;

  const apprW = pending ? `<section class="card" data-w="approvals"><h2><span class="ico">🗝</span>Awaiting approval</h2><p><b>${pending}</b> new account${pending > 1 ? 's are' : ' is'} waiting for approval.</p><a class="btn sm" href="#/admin/users">Review accounts</a></section>` : '';

  const actW = `<section class="card" data-w="activity"><h2><span class="ico">📖</span>Recent activity</h2>
    ${hist.length ? `<ul class="timeline">${hist.map((h) => { const p = person(h.personnel_id); return `<li><b>${p ? `<a href="#/personnel/${p.id}">${esc(p.character_name)}</a>` : 'Someone'}</b> ${esc(KIND[h.kind] || h.kind)}${h.to_rank && rankById(h.to_rank) ? ` (${esc(rankById(h.to_rank).name)})` : ''}<br><small>${esc(ago(h.created_at))}</small></li>`; }).join('')}</ul>` : `<div class="empty">${emptyArt()}Nothing recorded yet.</div>`}</section>`;

  const callW = can('dispatch.view') ? `<section class="card" data-w="calls"><h2><span class="ico">🚨</span>Emergency calls <span class="pill ${calls.length ? 'bad' : ''}">${calls.length}</span></h2>${calls.length ? calls.slice(0, 5).map((c) => `<p style="margin:.3rem 0"><span class="pill ${c.urgency === 'critical' || c.urgency === 'high' ? 'bad' : 'warn'}">${esc(c.urgency)}</span> <b>${esc(c.location)}</b> <small class="muted">${esc(ago(c.created_at))}</small></p>`).join('') : '<p class="muted">No calls waiting.</p>'}<a href="#/dispatch">Open the call board →</a></section>` : '';
  const quick = [];
  if (can('announcements.create')) quick.push(['#/announcements', '📜 Post an announcement']);
  if (can('recruitment.create')) quick.push(['#/admin/invitations', '✉️ Invite staff']);
  if (can('recruitment.approve')) quick.push(['#/admin/users', '🗝 Approve accounts']);
  if (can('ranks.admin')) quick.push(['#/admin/ranks', '🎖 Ranks and permissions']);
  if (can('audit.view')) quick.push(['#/admin/audit', '🔒 Audit ledger']);
  const qW = quick.length ? `<section class="card" data-w="actions"><h2><span class="ico">⚡</span>Quick actions</h2><div class="stack">${quick.map(([h, l]) => `<a class="btn ghost" href="${h}">${l}</a>`).join('')}</div></section>` : '';

  const map = { duty: dutyW, onduty: ondutyW, announce: annW, approvals: apprW, activity: actW, actions: qW, calls: callW };
  const col = (ids) => ids.filter((i) => !hidden.has(i)).map((i) => map[i]).join('');
  return { html: `${welcome}<div class="row between" style="margin-bottom:.6rem"><span></span><button class="btn ghost sm" id="custom">Customise dashboard</button></div>
    <div class="cols"><div>${col(['announce', 'onduty', 'activity'])}</div><div>${col(['duty', 'calls', 'approvals', 'actions'])}</div></div>`,
  after(el) {
    const timer = $('#dutytimer', el);
    if (timer) track(setInterval(() => { timer.textContent = fmtDur(Date.now() - new Date(timer.dataset.start)); }, 1000));
    track(setInterval(() => { if (!document.hidden && !document.querySelector('.scrim')) route(); }, 45000));
    const clock = $('#clockbtn', el);
    if (clock) clock.onclick = async () => { clock.disabled = true; try { await rpc(clock.dataset.act === 'in' ? 'clock_in' : 'clock_out'); toast(clock.dataset.act === 'in' ? 'You are on duty.' : 'You are off duty.'); await refresh(); } catch (e) { toast(e.message, true); clock.disabled = false; } };
    const st = $('#dstatus', el); if (st) st.onchange = async () => { try { await rpc('set_duty_status', { p_status: st.value }); toast('Status updated.'); await refresh(); } catch (e) { toast(e.message, true); } };
    $$('[data-ack]', el).forEach((b) => { b.onclick = async () => { try { await rpc('ack_announcement', { p_id: b.dataset.ack }); b.outerHTML = '<small class="muted">✓ Acknowledged</small>'; } catch (e) { toast(e.message, true); } }; });
    $('#custom', el).onclick = () => {
      const avail = WIDGETS.filter(([k]) => k !== 'approvals' || can('recruitment.approve')).filter(([k]) => k !== 'actions' || true);
      const m = modal(`<h2>Customise dashboard</h2><p class="muted small">Choose which panels to show. Panels you are not permitted to see never appear.</p>${avail.map(([k, l]) => `<label class="check"><input type="checkbox" value="${k}" ${hidden.has(k) ? '' : 'checked'}> ${esc(l)}</label>`).join('')}
        <div class="row end"><button class="btn ghost" data-x="no">Cancel</button><button class="btn" data-x="ok">Save</button></div>`, { label: 'Customise dashboard' });
      m.el.addEventListener('click', async (e) => { const b = e.target.closest('[data-x]'); if (!b) return; if (b.dataset.x === 'ok') { await savePrefs({ hidden: $$('input:not(:checked)', m.el).map((i) => i.value) }); m.close(); route(); } else m.close(); });
    };
  } };
}
