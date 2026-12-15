import { sb, rpc, run } from './api.js?v=3';
import { S, can, person, deptById } from './state.js?v=3';
import { esc, $, $$, toast, modal, emptyArt } from './ui.js?v=3';
import { route } from './bus.js?v=3';

let weekOffset = 0;
const startOfWeek = (off) => { const d = new Date(); d.setHours(0, 0, 0, 0); const day = (d.getDay() + 6) % 7; d.setDate(d.getDate() - day + off * 7); return d; };
const tm = (d) => new Date(d).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const dl = (d) => d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });

export async function viewRoster() {
  const from = startOfWeek(weekOffset), to = new Date(from); to.setDate(to.getDate() + 7);
  const all = await run(sb.from('shifts').select('*').order('starts_at'));
  const shifts = all.filter((s) => new Date(s.starts_at) < to && new Date(s.ends_at) > from);
  const mine = all.filter((s) => s.personnel_id === S.me.id && new Date(s.ends_at) > new Date()).slice(0, 5);
  const mgr = can('staff.edit');
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(from); d.setDate(d.getDate() + i); return d; });
  const dayShifts = (d) => { const e = new Date(d); e.setDate(e.getDate() + 1); return shifts.filter((s) => new Date(s.starts_at) >= d && new Date(s.starts_at) < e); };
  return { html: `<div class="row between"><h1>Duty roster</h1>${mgr ? '<button class="btn" id="newshift">Add shift</button>' : ''}</div>
    <section class="card"><h2>My next shifts</h2>${mine.length ? `<ul class="timeline">${mine.map((s) => `<li><b>${esc(dl(new Date(s.starts_at)))}</b> ${esc(tm(s.starts_at))} to ${esc(tm(s.ends_at))}${s.note ? ' · ' + esc(s.note) : ''}</li>`).join('')}</ul>` : '<p class="muted">You have no upcoming shifts.</p>'}</section>
    <div class="row between"><button class="btn ghost sm" id="prevw">← Previous week</button><b>Week of ${esc(from.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }))}</b><button class="btn ghost sm" id="nextw">Next week →</button></div>
    ${days.map((d) => { const l = dayShifts(d); return `<section class="card"><h3 style="margin-top:0">${esc(dl(d))}</h3>${l.length ? `<table><tbody>${l.map((s) => { const p = person(s.personnel_id); const dp = s.department_id && deptById(s.department_id); return `<tr><td style="width:9rem">${esc(tm(s.starts_at))} to ${esc(tm(s.ends_at))}</td><td>${p ? `<a href="#/personnel/${p.id}">${esc(p.character_name)}</a>` : 'Unknown'}${dp ? ' <span class="pill">' + esc(dp.name) + '</span>' : ''}${s.note ? ' <small class="muted">' + esc(s.note) + '</small>' : ''}</td>${mgr ? `<td style="width:5rem"><button class="btn ghost sm danger" data-del="${s.id}">Remove</button></td>` : ''}</tr>`; }).join('')}</tbody></table>` : '<p class="muted small">Nobody rostered.</p>'}</section>`; }).join('')}`,
  after(el) {
    $('#prevw', el).onclick = () => { weekOffset--; route(); }; $('#nextw', el).onclick = () => { weekOffset++; route(); };
    $$('[data-del]', el).forEach((b) => b.onclick = async () => { try { await rpc('delete_shift', { p_id: b.dataset.del }); toast('Removed.'); route(); } catch (e) { toast(e.message, true); } });
    const nb = $('#newshift', el); if (nb) nb.onclick = () => {
      const staff = S.people.filter((p) => p.employment_status === 'active');
      const def = new Date(); def.setHours(def.getHours() + 1, 0, 0, 0); const loc = new Date(def - def.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
      const m = modal(`<h2>Add shift</h2><form class="stack"><label class="field"><span>Who</span><select name="p">${staff.map((p) => `<option value="${p.id}">${esc(p.character_name)}</option>`).join('')}</select></label>
        <div class="row"><label class="field"><span>Starts</span><input type="datetime-local" name="s" value="${loc}" required></label><label class="field"><span>Hours (1 to 24)</span><input type="number" name="h" min="1" max="24" value="8" required style="width:6rem"></label></div>
        <label class="field"><span>Department (optional)</span><select name="d"><option value="">None</option>${S.departments.filter((d) => !d.archived).map((d) => `<option value="${d.id}">${esc(d.name)}</option>`).join('')}</select></label><label class="field"><span>Note</span><input name="n" maxlength="200"></label>
        <div class="row end"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn">Add</button></div></form>`, { label: 'Add shift' });
      m.el.querySelector('[data-x]').onclick = m.close;
      m.el.querySelector('form').onsubmit = async (e) => { e.preventDefault(); const f = e.target; const st = new Date(f.s.value); const en = new Date(st.getTime() + (+f.h.value) * 36e5);
        try { await rpc('save_shift', { p_id: null, p_personnel: f.p.value, p_dept: f.d.value || null, p_start: st.toISOString(), p_end: en.toISOString(), p_note: f.n.value }); m.close(); toast('Shift added.'); route(); } catch (er) { toast(er.message, true); } };
    };
  } };
}
