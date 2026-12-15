import { sb, rpc, run } from './api.js?v=2';
import { S, can, deptById } from './state.js?v=2';
import { esc, $, $$, nl2br, ago, toast, modal, emptyArt } from './ui.js?v=2';
import { route } from './bus.js?v=2';

export async function viewAnnouncements() {
  const [anns, reads] = await Promise.all([run(sb.from('announcements').select('*').order('pinned', { ascending: false }).order('created_at', { ascending: false }).limit(100)), run(sb.from('announcement_reads').select('announcement_id').eq('personnel_id', S.me.id))]);
  const seen = new Set(reads.map((r) => r.announcement_id)); const mgr = can('announcements.edit');
  const card = (a) => `<article class="ann ${esc(a.priority)} card" style="${a.archived ? 'opacity:.7' : ''}"><h3>${a.pinned ? '📌 ' : ''}${esc(a.title)} ${a.priority !== 'normal' ? `<span class="pill ${a.priority === 'emergency' ? 'bad' : 'warn'}">${esc(a.priority)}</span>` : ''}${a.archived ? ' <span class="pill">Archived</span>' : ''}</h3>
    <small class="muted">${esc(a.author_name)} · ${esc(ago(a.created_at))}${a.department_id && deptById(a.department_id) ? ' · ' + esc(deptById(a.department_id).name) : ''}</small><div class="body">${nl2br(a.body)}</div>
    <div class="row" style="margin-top:.5rem">${seen.has(a.id) ? '<small class="muted">✓ Acknowledged</small>' : `<button class="btn sm ghost" data-ack="${a.id}">Acknowledge</button>`}
    ${mgr ? `<button class="btn sm ghost" data-pin="${a.id}" data-v="${a.pinned}">${a.pinned ? 'Unpin' : 'Pin'}</button><button class="btn sm ghost" data-arch="${a.id}" data-v="${a.archived}">${a.archived ? 'Restore' : 'Archive'}</button>` : ''}</div></article>`;
  return { html: `<div class="row between"><h1>Announcements</h1>${can('announcements.create') ? '<button class="btn" id="newann">Post announcement</button>' : ''}</div>${anns.length ? anns.map(card).join('') : `<div class="card empty">${emptyArt()}No announcements.</div>`}`,
  after(el) {
    $$('[data-ack]', el).forEach((b) => b.onclick = async () => { try { await rpc('ack_announcement', { p_id: b.dataset.ack }); route(); } catch (e) { toast(e.message, true); } });
    const st = (attr, pin) => $$(`[data-${attr}]`, el).forEach((b) => b.onclick = async () => { const a = anns.find((x) => x.id === b.dataset[attr]); try { await rpc('set_announcement_state', { p_id: a.id, p_pinned: pin ? !a.pinned : a.pinned, p_archived: pin ? a.archived : !a.archived }); route(); } catch (e) { toast(e.message, true); } });
    st('pin', true); st('arch', false);
    const nb = $('#newann', el); if (nb) nb.onclick = () => {
      const em = can('announcements.approve');
      const m = modal(`<h2>Post an announcement</h2><form class="stack"><label class="field"><span>Title</span><input name="t" required minlength="2" maxlength="120"></label><label class="field"><span>Message</span><textarea name="b" rows="6" maxlength="5000" required></textarea></label>
        <div class="row"><label class="field"><span>Priority</span><select name="p"><option value="normal">Normal</option><option value="important">Important</option>${em ? '<option value="emergency">Emergency</option>' : ''}</select></label>
        <label class="field"><span>Audience</span><select name="d"><option value="">Everyone</option>${S.departments.filter((d) => !d.archived).map((d) => `<option value="${d.id}">${esc(d.name)}</option>`).join('')}</select></label></div>
        <label class="check"><input type="checkbox" name="pin"> Pin to the top</label><div class="row end"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn">Post</button></div></form>`, { label: 'Post announcement', wide: true });
      m.el.querySelector('[data-x]').onclick = m.close;
      m.el.querySelector('form').onsubmit = async (e) => { e.preventDefault(); const f = e.target; try { await rpc('post_announcement', { p_title: f.t.value, p_body: f.b.value, p_priority: f.p.value, p_pinned: f.pin.checked, p_department: f.d.value || null, p_expires: null }); m.close(); toast('Posted.'); route(); } catch (er) { toast(er.message, true); } };
    };
  } };
}
