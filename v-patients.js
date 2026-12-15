import { sb, rpc, run } from './api.js?v=3';
import { S, can, person } from './state.js?v=3';
import { esc, $, $$, nl2br, fmtDate, fmtDT, ago, toast, modal, confirmDialog, emptyArt } from './ui.js?v=3';
import { route, refresh } from './bus.js?v=3';

const STATUS = { registered: ['Registered', ''], admitted: ['Admitted', 'warn'], discharged: ['Discharged', 'ok'], deceased: ['Deceased', 'bad'] };
const KIND = { consultation: '🩺 Consultation', treatment: '💊 Treatment', progress: '📈 Progress', discharge: '🚪 Discharge', addendum: '✏️ Addendum' };
const stPill = (s) => { const [l, c] = STATUS[s] || [s, '']; return `<span class="pill ${c}">${esc(l)}</span>`; };
let filt = { q: '', status: 'all', archived: false };

export async function viewPatients() {
  const [pts, adm, wards] = await Promise.all([
    run(sb.from('patients').select('*').order('created_at', { ascending: false }).limit(500)),
    can('wards.view') ? run(sb.from('admissions').select('*').is('discharged_at', null)) : Promise.resolve([]),
    can('wards.view') ? run(sb.from('wards').select('*')) : Promise.resolve([]),
  ]);
  const where = (pid) => { const a = adm.find((x) => x.patient_id === pid); const w = a && wards.find((x) => x.id === a.ward_id); return a ? `${w ? esc(w.name) : 'Ward'}, bed ${a.bed}` : ''; };
  const list = () => pts.filter((p) => (filt.archived ? true : !p.archived) && (filt.status === 'all' || p.status === filt.status) &&
    (!filt.q || `${p.name} ${p.patient_number}`.toLowerCase().includes(filt.q.toLowerCase())));
  const draw = () => { const l = list(); return l.length ? `<table><thead><tr><th>No.</th><th>Name</th><th>Age</th><th>Status</th><th>Where</th></tr></thead><tbody>${l.map((p) => `<tr style="${p.archived ? 'opacity:.6' : ''}"><td>${esc(p.patient_number)}</td><td><a href="#/patients/${p.id}"><b>${esc(p.name)}</b></a>${p.archived ? ' <span class="pill">Archived</span>' : ''}</td><td>${p.age ?? '-'}</td><td>${stPill(p.status)}</td><td>${where(p.id)}</td></tr>`).join('')}</tbody></table>` : `<div class="empty">${emptyArt()}No patients match.</div>`; };
  return { html: `<div class="row between"><h1>Patients</h1>${can('patients.create') ? '<button class="btn" id="newp">Register patient</button>' : ''}</div>
    <p class="small muted">All patients here are fictional. Do not enter real people.</p>
    <section class="card"><div class="row" style="align-items:flex-end"><label class="field grow"><span>Search</span><input type="search" id="pq" value="${esc(filt.q)}" placeholder="Name or number"></label>
      <label class="field"><span>Status</span><select id="ps">${[['all', 'All'], ['registered', 'Registered'], ['admitted', 'Admitted'], ['discharged', 'Discharged'], ['deceased', 'Deceased']].map(([v, l]) => `<option value="${v}" ${filt.status === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      ${can('patients.archive') ? `<label class="check"><input type="checkbox" id="pa" ${filt.archived ? 'checked' : ''}> Show archived</label>` : ''}</div><div id="plist">${draw()}</div></section>`,
  after(el) {
    const upd = () => { $('#plist', el).innerHTML = draw(); };
    $('#pq', el).oninput = (e) => { filt.q = e.target.value; upd(); };
    $('#ps', el).onchange = (e) => { filt.status = e.target.value; upd(); };
    const pa = $('#pa', el); if (pa) pa.onchange = (e) => { filt.archived = e.target.checked; upd(); };
    const nb = $('#newp', el); if (nb) nb.onclick = () => patientForm(null);
  } };
}

function patientForm(p) {
  const m = modal(`<h2>${p ? 'Edit' : 'Register'} patient</h2><form class="stack"><label class="field"><span>Name (fictional)</span><input name="n" value="${esc(p ? p.name : '')}" required minlength="2" maxlength="80"></label>
    <div class="row"><label class="field"><span>Age</span><input type="number" name="a" min="0" max="1000" value="${p && p.age != null ? p.age : ''}" style="width:6rem"></label><label class="field grow"><span>Gender (optional)</span><input name="g" value="${esc(p ? p.gender : '')}" maxlength="30"></label></div>
    <label class="field"><span>Allergies</span><input name="al" value="${esc(p ? p.allergies : '')}" maxlength="500"></label>
    <label class="field"><span>Known conditions</span><input name="c" value="${esc(p ? p.conditions : '')}" maxlength="500"></label>
    <label class="field"><span>Summary</span><textarea name="s" maxlength="1500">${esc(p ? p.summary : '')}</textarea></label>
    <div class="row end"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn">Save</button></div></form>`, { label: 'Patient', wide: true });
  m.el.querySelector('[data-x]').onclick = m.close;
  m.el.querySelector('form').onsubmit = async (e) => { e.preventDefault(); const f = e.target;
    try { const id = await rpc('save_patient', { p_id: p ? p.id : null, p_name: f.n.value, p_age: f.a.value === '' ? null : +f.a.value, p_gender: f.g.value, p_allergies: f.al.value, p_conditions: f.c.value, p_summary: f.s.value });
      m.close(); toast('Saved.'); if (!p) location.hash = '#/patients/' + id; else route(); } catch (er) { toast(er.message, true); } };
}

export async function viewPatient(id) {
  const rows = await run(sb.from('patients').select('*').eq('id', id));
  const p = rows[0];
  if (!p) return { html: '<div class="card"><h2>Not found</h2><p>That patient does not exist, or you may not view them.</p><a class="btn" href="#/patients">Back to patients</a></div>' };
  const [reports, open, wards] = await Promise.all([
    run(sb.from('patient_reports').select('*').eq('patient_id', id).order('id', { ascending: false })),
    can('wards.view') ? run(sb.from('admissions').select('*').eq('patient_id', id).is('discharged_at', null)) : Promise.resolve([]),
    can('wards.view') ? run(sb.from('wards').select('*').order('name')) : Promise.resolve([]),
  ]);
  const adm = open[0], aw = adm && wards.find((w) => w.id === adm.ward_id);
  const acts = [];
  if (can('patients.edit')) acts.push(['edit', 'Edit details'], ['report', 'Add report']);
  if (can('wards.edit') && !p.archived && !adm) acts.push(['admit', 'Admit to ward']);
  if (can('wards.edit') && adm) acts.push(['discharge', 'Discharge']);
  if (can('patients.edit') && !adm) acts.push(['status', 'Change status']);
  if (can('patients.archive')) acts.push(['archive', p.archived ? 'Restore' : 'Archive']);
  return { html: `<a href="#/patients" class="small">← All patients</a>
  <section class="card"><div class="row between"><div><h1 style="margin:0">${esc(p.name)}</h1><div class="row" style="margin-top:.4rem"><span class="pill">${esc(p.patient_number)}</span>${stPill(p.status)}${p.archived ? '<span class="pill">Archived</span>' : ''}${adm ? `<span class="pill warn">${aw ? esc(aw.name) : 'Ward'}, bed ${adm.bed}</span>` : ''}</div></div></div>
    <dl class="kv"><dt>Age</dt><dd>${p.age ?? '-'}</dd><dt>Gender</dt><dd>${esc(p.gender) || '-'}</dd><dt>Allergies</dt><dd>${esc(p.allergies) || 'None recorded'}</dd><dt>Conditions</dt><dd>${esc(p.conditions) || 'None recorded'}</dd></dl>
    ${p.summary ? `<h3>Summary</h3><p>${nl2br(p.summary)}</p>` : ''}
    ${acts.length ? `<div class="row">${acts.map(([k, l]) => `<button class="btn ghost sm" data-act="${k}">${esc(l)}</button>`).join('')}</div>` : ''}</section>
  <section class="card"><h2>Clinical record</h2>${reports.length ? `<ul class="timeline">${reports.map((r) => `<li><b>${esc(KIND[r.kind] || r.kind)}</b>${r.title ? ' · ' + esc(r.title) : ''}<br>${nl2br(r.body)}<br><small>${esc(fmtDT(r.created_at))} · ${esc(r.author_name)}</small></li>`).join('')}</ul>` : `<div class="empty">${emptyArt()}No entries yet.</div>`}
    <p class="small muted">Entries cannot be edited or removed. To correct one, add an addendum.</p></section>
  ${can('confidential.view') || can('confidential.create') ? `<section class="card"><h2>🔒 Confidential notes</h2><p class="small muted">Opening these notes is recorded in the audit ledger.</p><div id="conf">${can('confidential.view') ? '<button class="btn ghost" id="showconf">Open confidential notes</button>' : ''}</div>${can('confidential.create') ? '<div style="margin-top:.6rem"><button class="btn ghost sm" id="addconf">Add confidential note</button></div>' : ''}</section>` : ''}`,
  after(el) {
    const ask = (title, fields, ok) => new Promise((res) => { const m = modal(`<h2>${esc(title)}</h2><form class="stack">${fields}<div class="row end"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn">${esc(ok)}</button></div></form>`, { label: title });
      m.el.querySelector('[data-x]').onclick = () => { m.close(); res(null); }; m.el.querySelector('form').onsubmit = (e) => { e.preventDefault(); const f = e.target; m.close(); res(f); }; });
    const act = async (fn, msg) => { try { await fn(); toast(msg); await refresh(); } catch (e) { toast(e.message, true); } };
    $$('[data-act]', el).forEach((b) => b.onclick = async () => {
      const a = b.dataset.act;
      if (a === 'edit') return patientForm(p);
      if (a === 'report') { const f = await ask('Add a report', `<label class="field"><span>Type</span><select name="k">${Object.entries(KIND).map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select></label><label class="field"><span>Title (optional)</span><input name="t" maxlength="120"></label><label class="field"><span>Report</span><textarea name="b" required maxlength="4000" rows="6"></textarea></label>`, 'Save report'); if (f) act(() => rpc('add_report', { p_patient: p.id, p_kind: f.k.value, p_title: f.t.value, p_body: f.b.value }), 'Report added.'); }
      if (a === 'admit') { const free = wards.filter((w) => !w.archived); if (!free.length) return toast('There are no wards to admit to.', true);
        const f = await ask('Admit to ward', `<label class="field"><span>Ward</span><select name="w">${free.map((w) => `<option value="${w.id}">${esc(w.name)} (${w.capacity} beds)</option>`).join('')}</select></label><label class="field"><span>Bed number</span><input type="number" name="b" min="1" required style="width:6rem"></label><label class="field"><span>Reason</span><input name="r" maxlength="500"></label>`, 'Admit');
        if (f) act(() => rpc('admit_patient', { p_patient: p.id, p_ward: f.w.value, p_bed: +f.b.value, p_reason: f.r.value }), 'Admitted.'); }
      if (a === 'discharge') { const f = await ask('Discharge patient', `<label class="field"><span>Discharge note</span><textarea name="n" maxlength="1000"></textarea></label>`, 'Discharge'); if (f) act(() => rpc('discharge_patient', { p_admission: adm.id, p_note: f.n.value }), 'Discharged.'); }
      if (a === 'status') { const f = await ask('Change status', `<label class="field"><span>Status</span><select name="s"><option value="registered">Registered</option><option value="discharged">Discharged</option><option value="deceased">Deceased</option></select></label>`, 'Save'); if (f) act(() => rpc('set_patient_status', { p_id: p.id, p_status: f.s.value }), 'Status changed.'); }
      if (a === 'archive') { if (await confirmDialog(p.archived ? 'Restore patient' : 'Archive patient', p.archived ? 'Make this record visible to staff again?' : 'Archived records are hidden from ordinary staff.', p.archived ? 'Restore' : 'Archive')) act(() => rpc('archive_patient', { p_id: p.id, p_archived: !p.archived }), 'Done.'); }
    });
    const sc = $('#showconf', el); if (sc) sc.onclick = async () => { try { const rows = await rpc('confidential_list', { p_patient: p.id });
      $('#conf', el).innerHTML = rows.length ? `<ul class="timeline">${rows.map((r) => `<li>${nl2br(r.body)}<br><small>${esc(fmtDT(r.created_at))} · ${esc(r.author_name)}</small></li>`).join('')}</ul>` : '<p class="muted">No confidential notes.</p>'; } catch (e) { toast(e.message, true); } };
    const ac = $('#addconf', el); if (ac) ac.onclick = async () => { const f = await ask('Add confidential note', `<label class="field"><span>Note</span><textarea name="b" required maxlength="3000" rows="5"></textarea></label>`, 'Save'); if (f) { try { await rpc('add_confidential', { p_patient: p.id, p_body: f.b.value }); toast('Saved.'); if (sc) sc.click(); } catch (e) { toast(e.message, true); } } };
  } };
}
