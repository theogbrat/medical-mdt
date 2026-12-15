import { sb, rpc, run } from './api.js?v=3';
import { S, can } from './state.js?v=3';
import { esc, $, $$, toast, modal, emptyArt } from './ui.js?v=3';
import { route, refresh } from './bus.js?v=3';

export async function viewWards() {
  const [wards, adm] = await Promise.all([run(sb.from('wards').select('*').order('name')), run(sb.from('admissions').select('*').is('discharged_at', null))]);
  const pts = can('patients.view') ? await run(sb.from('patients').select('id,name,patient_number,status').eq('status', 'admitted')) : [];
  const pname = (id) => { const p = pts.find((x) => x.id === id); return p ? p : null; };
  const vis = wards.filter((w) => !w.archived || adm.some((a) => a.ward_id === w.id));
  const card = (w) => { const ad = adm.filter((a) => a.ward_id === w.id); const beds = Array.from({ length: w.capacity }, (_, i) => i + 1);
    return `<section class="card"><div class="row between"><h2 style="margin:0">${esc(w.name)} ${w.archived ? '<span class="pill">Archived</span>' : ''}</h2><div class="row"><span class="pill ${ad.length >= w.capacity ? 'bad' : 'ok'}">${ad.length} of ${w.capacity} beds</span>${can('wards.admin') ? `<button class="btn ghost sm" data-w="${w.id}">Edit ward</button>` : ''}</div></div>
      ${w.description ? `<p class="muted">${esc(w.description)}</p>` : ''}
      <div class="beds">${beds.map((b) => { const a = ad.find((x) => x.bed === b); const p = a && pname(a.patient_id);
        return a ? `<a class="bed taken" href="${can('patients.view') ? '#/patients/' + a.patient_id : '#/wards'}" title="${esc(a.reason)}"><b>${b}</b><span>${p ? esc(p.name) : 'Patient'}</span></a>`
          : (can('wards.edit') && !w.archived ? `<button class="bed free" data-admit="${w.id}" data-bed="${b}"><b>${b}</b><span>Free</span></button>` : `<div class="bed free"><b>${b}</b><span>Free</span></div>`); }).join('')}</div></section>`; };
  return { html: `<div class="row between"><h1>Wards</h1>${can('wards.admin') ? '<button class="btn" id="neww">New ward</button>' : ''}</div>${vis.length ? vis.map(card).join('') : `<div class="card empty">${emptyArt()}No wards yet.</div>`}`,
  after(el) {
    const wardForm = (w) => { const m = modal(`<h2>${w ? 'Edit' : 'New'} ward</h2><form class="stack"><label class="field"><span>Name</span><input name="n" value="${esc(w ? w.name : '')}" required maxlength="60"></label><label class="field"><span>Description</span><input name="d" value="${esc(w ? w.description : '')}" maxlength="400"></label><label class="field"><span>Number of beds</span><input type="number" name="c" min="1" max="200" value="${w ? w.capacity : 8}" required style="width:7rem"></label>${w ? `<label class="check"><input type="checkbox" name="a" ${w.archived ? 'checked' : ''}> Archived</label>` : ''}<div class="row end"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn">Save</button></div></form>`, { label: 'Ward' });
      m.el.querySelector('[data-x]').onclick = m.close;
      m.el.querySelector('form').onsubmit = async (e) => { e.preventDefault(); const f = e.target; try { await rpc('save_ward', { p_id: w ? w.id : null, p_name: f.n.value, p_desc: f.d.value, p_capacity: +f.c.value, p_archived: f.a ? f.a.checked : false }); m.close(); toast('Saved.'); route(); } catch (er) { toast(er.message, true); } }; };
    const nb = $('#neww', el); if (nb) nb.onclick = () => wardForm(null);
    $$('[data-w]', el).forEach((b) => b.onclick = () => wardForm(wards.find((w) => w.id === b.dataset.w)));
    $$('[data-admit]', el).forEach((b) => b.onclick = async () => {
      let cands = []; try { cands = await run(sb.from('patients').select('id,name,patient_number,status').eq('archived', false).order('name')); } catch (e) { return toast('You cannot see the patient list.', true); }
      cands = cands.filter((p) => p.status !== 'admitted' && p.status !== 'deceased');
      if (!cands.length) return toast('No patients are waiting to be admitted. Register one first.', true);
      const w = wards.find((x) => x.id === b.dataset.admit);
      const m = modal(`<h2>Admit to ${esc(w.name)}, bed ${b.dataset.bed}</h2><form class="stack"><label class="field"><span>Patient</span><select name="p">${cands.map((p) => `<option value="${p.id}">${esc(p.name)} (${esc(p.patient_number)})</option>`).join('')}</select></label><label class="field"><span>Reason</span><input name="r" maxlength="500"></label><div class="row end"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn">Admit</button></div></form>`, { label: 'Admit patient' });
      m.el.querySelector('[data-x]').onclick = m.close;
      m.el.querySelector('form').onsubmit = async (e) => { e.preventDefault(); try { await rpc('admit_patient', { p_patient: e.target.p.value, p_ward: w.id, p_bed: +b.dataset.bed, p_reason: e.target.r.value }); m.close(); toast('Admitted.'); route(); } catch (er) { toast(er.message, true); } };
    });
  } };
}
