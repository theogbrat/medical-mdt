import { sb, rpc, run, uploadPortrait } from './api.js?v=3';
import { S, can, rankById, deptsOf, person, portrait, rankInScope, myLevel } from './state.js?v=3';
import { esc, $, $$, nl2br, fmtDate, fmtDT, ago, avatar, toast, modal, confirmDialog, emptyArt } from './ui.js?v=3';
import { refresh, route } from './bus.js?v=3';
import { rankBadge } from './v-dashboard.js?v=3';

const STATUS = { active: 'Active', on_leave: 'On leave', suspended: 'Suspended', dismissed: 'Dismissed', retired: 'Retired', applicant: 'Applicant' };
const HIST = { recruitment: ['🚪', 'Joined'], promotion: ['⬆️', 'Promoted'], demotion: ['⬇️', 'Rank changed'], transfer: ['🔀', 'Assigned'], commendation: ['🏅', 'Commendation'], qualification: ['📜', 'Qualification'], warning: ['⚠️', 'Warning'], suspension: ['⛔', 'Suspended'], dismissal: ['✖', 'Dismissed'], reinstatement: ['↩️', 'Reinstated'], note: ['📝', 'Note'] };
const statusPill = (s) => `<span class="pill ${s === 'active' ? 'ok' : s === 'on_leave' ? 'warn' : 'bad'}">${esc(STATUS[s] || s)}</span>`;
let filt = { q: '', dept: '', rank: '', status: 'active' };

export async function viewDirectory() {
  const dq = new URLSearchParams((location.hash.split('?')[1] || '')).get('dept'); if (dq) filt.dept = dq;
  const draw = () => {
    const q = filt.q.toLowerCase();
    const list = S.people.filter((p) => (filt.status === 'all' || p.employment_status === filt.status || (filt.status === 'active' && p.employment_status === 'on_leave')) &&
      (!filt.rank || p.rank_id === filt.rank) && (!filt.dept || deptsOf(p.id).some((d) => d.id === filt.dept)) &&
      (!q || `${p.character_name} ${p.personnel_number} ${p.specialisation}`.toLowerCase().includes(q)));
    return list.length ? `<div class="people">${list.map((p) => { const r = rankById(p.rank_id); return `<a class="person" href="#/personnel/${p.id}">${avatar(p, '', () => portrait(p))}<div><b>${esc(p.character_name)}</b><small>${r ? esc(r.insignia + ' ' + r.name) : 'No rank'} · ${esc(p.personnel_number)}</small><small>${deptsOf(p.id).map((d) => esc(d.icon + ' ' + d.name)).join(', ') || 'No department'}</small></div></a>`; }).join('')}</div>`
      : `<div class="empty">${emptyArt()}No one matches those filters.</div>`;
  };
  const opts = (arr, sel, all) => `<option value="">${all}</option>` + arr.map((x) => `<option value="${x.id}" ${sel === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
  return { html: `<h1>Personnel</h1><section class="card"><div class="row" style="align-items:flex-end">
    <label class="field grow"><span>Search</span><input type="search" id="fq" value="${esc(filt.q)}" placeholder="Name, number or specialisation"></label>
    <label class="field"><span>Department</span><select id="fd">${opts(S.departments.filter((d) => !d.archived), filt.dept, 'All departments')}</select></label>
    <label class="field"><span>Rank</span><select id="fr">${opts(S.ranks.filter((r) => !r.archived), filt.rank, 'All ranks')}</select></label>
    <label class="field"><span>Status</span><select id="fs">${[['active', 'Active'], ['suspended', 'Suspended'], ['dismissed', 'Dismissed'], ['retired', 'Retired'], ['all', 'Everyone']].map(([v, l]) => `<option value="${v}" ${filt.status === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
    <p class="small muted" id="count"></p><div id="list">${draw()}</div></section>`,
  after(el) {
    const upd = () => { $('#list', el).innerHTML = draw(); };
    $('#fq', el).oninput = (e) => { filt.q = e.target.value; upd(); };
    $('#fd', el).onchange = (e) => { filt.dept = e.target.value; upd(); };
    $('#fr', el).onchange = (e) => { filt.rank = e.target.value; upd(); };
    $('#fs', el).onchange = (e) => { filt.status = e.target.value; upd(); };
  } };
}

export async function viewProfile(id) {
  const p = person(id);
  if (!p) return { html: `<div class="card"><h2>Not found</h2><p>That person does not exist, or you may not view them.</p><a class="btn" href="#/personnel">Back to personnel</a></div>` };
  const [hist, duty] = await Promise.all([
    run(sb.from('personnel_history').select('*').eq('personnel_id', id).order('id', { ascending: false }).limit(100)),
    can('staff.view') ? run(sb.from('duty_sessions').select('*').eq('personnel_id', id).order('started_at', { ascending: false }).limit(10)) : Promise.resolve([]),
  ]);
  const rank = rankById(p.rank_id), depts = deptsOf(p.id), mine = S.me && S.me.id === p.id;
  const target = rank ? rank.level : 0; const ownerTarget = false;
  const reach = S.owner || (!mine && target < myLevel());
  const acts = [];
  if (can('staff.edit') || mine) acts.push(['edit', 'Edit profile']);
  if (can('staff.edit')) acts.push(['depts', 'Departments']);
  if (can('promotions.edit') && reach) acts.push(['rank', 'Change rank']);
  if (can('staff.create')) acts.push(['commendation', 'Commend']);
  if (can('training.create')) acts.push(['qualification', 'Award qualification']);
  if (can('discipline.create') && !mine) acts.push(['warning', 'Issue warning']);
  if (can('staff.edit')) acts.push(['note', 'Add note']);
  if (can('discipline.approve') && reach) { if (p.employment_status === 'active') acts.push(['suspended', 'Suspend'], ['dismissed', 'Dismiss'], ['on_leave', 'Set on leave']); else acts.push(['active', 'Reinstate']); }
  return { html: `<a href="#/personnel" class="small">← All personnel</a>
  <section class="card"><div class="row" style="gap:1.2rem">${avatar(p, 'xl', () => portrait(p))}<div style="flex:1;min-width:220px"><h1 style="margin:0">${esc(p.character_name)}</h1>
    <div class="row" style="margin:.4rem 0">${rankBadge(rank)}${statusPill(p.employment_status)}<span class="pill">${esc(p.personnel_number)}</span></div>
    <p class="muted" style="margin:.2rem 0">${p.specialisation ? esc(p.specialisation) + ' · ' : ''}Joined ${esc(fmtDate(p.recruited_at))}</p>
    <div class="row">${depts.map((d) => `<span class="pill" style="border-color:${esc(d.color)}">${esc(d.icon)} ${esc(d.name)}</span>`).join('') || '<span class="muted small">No department yet</span>'}</div></div></div>
    ${p.bio ? `<h3>Biography</h3><p>${nl2br(p.bio)}</p>` : ''}
    ${acts.length ? `<div class="row" style="margin-top:1rem">${acts.map(([k, l]) => `<button class="btn ${['suspended', 'dismissed', 'warning'].includes(k) ? 'danger' : 'ghost'} sm" data-act="${k}">${esc(l)}</button>`).join('')}</div>` : ''}</section>
  <section class="card"><h2>Service record</h2>${hist.length ? `<ul class="timeline">${hist.map((h) => { const [ic, lb] = HIST[h.kind] || ['•', h.kind]; const fr = rankById(h.from_rank), to = rankById(h.to_rank);
      return `<li><b>${ic} ${esc(lb)}</b>${fr || to ? ` <span class="muted">${fr ? esc(fr.name) : ''}${fr && to ? ' → ' : ''}${to ? esc(to.name) : ''}</span>` : ''}<br>${h.detail ? nl2br(h.detail) + '<br>' : ''}<small>${esc(fmtDT(h.created_at))}${h.actor_name ? ' · ' + esc(h.actor_name) : ''}</small></li>`; }).join('')}</ul>` : `<div class="empty">${emptyArt()}No entries yet.</div>`}</section>
  ${can('staff.view') ? `<section class="card"><h2>Recent duty</h2>${duty.length ? `<table><thead><tr><th>Started</th><th>Ended</th><th>Note</th>${can('staff.admin') ? '<th></th>' : ''}</tr></thead><tbody>${duty.map((d) => `<tr><td>${esc(fmtDT(d.started_at))}</td><td>${d.ended_at ? esc(fmtDT(d.ended_at)) : '<span class="pill ok">On duty</span>'}</td><td>${esc(d.note || '')}</td>${can('staff.admin') && d.ended_at ? `<td><button class="btn ghost sm" data-fix="${d.id}">Correct</button></td>` : ''}</tr>`).join('')}</tbody></table>` : '<p class="muted">No duty recorded.</p>'}</section>` : ''}`,
  after(el) {
    const done = async (msg) => { toast(msg); await refresh(); };
    const ask = (title, label, ok, opts = {}) => new Promise((res) => {
      const m = modal(`<h2>${esc(title)}</h2><form class="stack"><label class="field"><span>${esc(label)}</span><textarea name="t" maxlength="1500" ${opts.optional ? '' : 'required'}></textarea></label><div class="row end"><button type="button" class="btn ghost" data-x="no">Cancel</button><button class="btn ${opts.danger ? 'danger' : ''}">${esc(ok)}</button></div></form>`, { label: title });
      m.el.querySelector('[data-x]').onclick = () => { m.close(); res(null); };
      m.el.querySelector('form').onsubmit = (e) => { e.preventDefault(); const v = e.target.t.value; m.close(); res(v); };
    });
    $$('[data-act]', el).forEach((b) => b.onclick = async () => {
      const a = b.dataset.act;
      try {
        if (a === 'edit') return editProfile(p, mine);
        if (a === 'depts') return editDepts(p);
        if (a === 'rank') return changeRank(p);
        if (['commendation', 'qualification', 'warning', 'note'].includes(a)) {
          const t = await ask({ commendation: 'Record a commendation', qualification: 'Award a qualification', warning: 'Issue a warning', note: 'Add a note' }[a], 'Details', 'Save', { danger: a === 'warning' });
          if (t) { await rpc('add_history', { p_personnel: p.id, p_kind: a, p_detail: t }); await done('Recorded.'); } return;
        }
        if (['suspended', 'dismissed', 'on_leave', 'active'].includes(a)) {
          const hard = a === 'suspended' || a === 'dismissed';
          const t = await ask({ suspended: 'Suspend', dismissed: 'Dismiss', on_leave: 'Set on leave', active: 'Reinstate' }[a] + ' ' + p.character_name, hard ? 'Reason (required)' : 'Note (optional)', 'Confirm', { danger: hard, optional: !hard });
          if (t === null) return;
          await rpc('set_employment', { p_personnel: p.id, p_status: a, p_reason: t }); await done('Updated.');
        }
      } catch (e) { toast(e.message, true); }
    });
    $$('[data-fix]', el).forEach((b) => b.onclick = () => {
      const d = duty.find((x) => x.id === b.dataset.fix); const loc = (t) => new Date(new Date(t) - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
      const m = modal(`<h2>Correct duty record</h2><form class="stack"><label class="field"><span>Started</span><input type="datetime-local" name="s" value="${loc(d.started_at)}" required></label><label class="field"><span>Ended</span><input type="datetime-local" name="e" value="${loc(d.ended_at)}" required></label><label class="field"><span>Reason</span><input name="n" required maxlength="200"></label><div class="row end"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn">Save</button></div></form>`, { label: 'Correct duty' });
      m.el.querySelector('[data-x]').onclick = m.close;
      m.el.querySelector('form').onsubmit = async (e) => { e.preventDefault(); const f = e.target; try { await rpc('correct_duty', { p_session: d.id, p_start: new Date(f.s.value).toISOString(), p_end: new Date(f.e.value).toISOString(), p_note: f.n.value }); m.close(); await done('Corrected.'); } catch (er) { toast(er.message, true); } };
    });
  } };
}

function editProfile(p, mine) {
  const m = modal(`<h2>Edit profile</h2><form class="stack" id="pf"><label class="field"><span>Character name</span><input name="n" value="${esc(p.character_name)}" required minlength="2" maxlength="80"></label>
    <label class="field"><span>Specialisation</span><input name="s" value="${esc(p.specialisation)}" maxlength="80"></label>
    <label class="field"><span>Biography</span><textarea name="b" maxlength="3000">${esc(p.bio)}</textarea></label>
    <label class="field"><span>New portrait (JPEG, PNG or WebP, up to 2 MB)</span><input type="file" name="f" accept="image/jpeg,image/png,image/webp"></label>
    <div class="row end"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn">Save</button></div></form>`, { label: 'Edit profile' });
  m.el.querySelector('[data-x]').onclick = m.close;
  $('#pf', m.el).onsubmit = async (e) => { e.preventDefault(); const f = e.target;
    try { let path = null; if (f.f.files[0]) path = await uploadPortrait(p.id, f.f.files[0]);
      await rpc('save_profile', { p_personnel: p.id, p_name: f.n.value, p_spec: f.s.value, p_bio: f.b.value, p_portrait: path }); m.close(); toast('Profile saved.'); await refresh(); } catch (er) { toast(er.message, true); } };
}
function editDepts(p) {
  const cur = new Set(deptsOf(p.id).map((d) => d.id)); const prim = (deptsOf(p.id)[0] || {}).id;
  const ds = S.departments.filter((d) => !d.archived);
  const m = modal(`<h2>Departments for ${esc(p.character_name)}</h2><form class="stack"><div>${ds.map((d) => `<label class="check"><input type="checkbox" name="d" value="${d.id}" ${cur.has(d.id) ? 'checked' : ''}> ${esc(d.icon)} ${esc(d.name)}</label>`).join('')}</div>
    <label class="field"><span>Primary department</span><select name="p">${ds.map((d) => `<option value="${d.id}" ${d.id === prim ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select></label>
    <label class="field"><span>Reason (optional)</span><input name="r" maxlength="200"></label><div class="row end"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn">Save</button></div></form>`, { label: 'Departments' });
  m.el.querySelector('[data-x]').onclick = m.close;
  m.el.querySelector('form').onsubmit = async (e) => { e.preventDefault(); const f = e.target; const sel = $$('input[name=d]:checked', f).map((i) => i.value);
    try { await rpc('set_departments', { p_personnel: p.id, p_departments: sel, p_primary: sel.length ? (sel.includes(f.p.value) ? f.p.value : sel[0]) : null, p_reason: f.r.value }); m.close(); toast('Departments updated.'); await refresh(); } catch (er) { toast(er.message, true); } };
}
function changeRank(p) {
  const rs = S.ranks.filter((r) => !r.archived && rankInScope(r) && r.id !== p.rank_id);
  if (!rs.length) return toast('There is no rank you are permitted to assign.', true);
  const m = modal(`<h2>Change rank for ${esc(p.character_name)}</h2><p class="small muted">You can only choose ranks below your own level, whose powers you also hold.</p><form class="stack"><label class="field"><span>New rank</span><select name="r">${rs.map((r) => `<option value="${r.id}">${esc(r.insignia + ' ' + r.name)} (level ${r.level})</option>`).join('')}</select></label>
    <label class="field"><span>Reason</span><input name="t" maxlength="300" required></label><div class="row end"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn">Save</button></div></form>`, { label: 'Change rank' });
  m.el.querySelector('[data-x]').onclick = m.close;
  m.el.querySelector('form').onsubmit = async (e) => { e.preventDefault(); const f = e.target; try { await rpc('set_rank', { p_personnel: p.id, p_rank: f.r.value, p_reason: f.t.value }); m.close(); toast('Rank changed.'); await refresh(); } catch (er) { toast(er.message, true); } };
}
