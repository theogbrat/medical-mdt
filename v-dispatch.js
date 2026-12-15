import { sb, rpc, run } from './api.js?v=3';
import { S, can } from './state.js?v=3';
import { esc, $, $$, nl2br, fmtDT, ago, toast, modal, emptyArt } from './ui.js?v=3';
import { route, track } from './bus.js?v=3';

const ORDER = { critical: 0, high: 1, medium: 2, low: 3 };
const UR = { critical: 'bad', high: 'bad', medium: 'warn', low: '' };
export const urPill = (u) => `<span class="pill ${UR[u] || ''}">${esc(u)}</span>`;

export async function viewDispatch() {
  const calls = await run(sb.from('dispatch_calls').select('*').order('created_at', { ascending: false }).limit(60));
  const open = calls.filter((c) => c.status === 'open').sort((a, b) => ORDER[a.urgency] - ORDER[b.urgency] || new Date(a.created_at) - new Date(b.created_at));
  const claimed = calls.filter((c) => c.status === 'claimed'); const closed = calls.filter((c) => ['resolved', 'cancelled'].includes(c.status)).slice(0, 15);
  const meId = S.me.id, edit = can('dispatch.edit'), adm = can('dispatch.admin');
  const card = (c) => `<article class="call ${esc(c.urgency)} card"><div class="row between"><h3 style="margin:0">${esc(c.call_number)} · ${esc(c.location)}</h3>${urPill(c.urgency)}</div>
    <p>${nl2br(c.description)}</p><small class="muted">${c.reporter ? 'Reported by ' + esc(c.reporter) + ' · ' : ''}logged ${esc(ago(c.created_at))} by ${esc(c.created_by_name)}</small>
    ${c.status === 'claimed' ? `<p><span class="pill warn">Responding</span> <b>${esc(c.claimed_by_name)}</b> since ${esc(ago(c.claimed_at))}</p>` : ''}
    ${c.status === 'resolved' || c.status === 'cancelled' ? `<p><span class="pill ${c.status === 'resolved' ? 'ok' : ''}">${esc(c.status)}</span> ${esc(c.outcome)}</p>` : ''}
    <div class="row">${c.status === 'open' && edit ? `<button class="btn sm" data-claim="${c.id}">Take this call</button>` : ''}
      ${c.status === 'claimed' && edit && (c.claimed_by === meId || adm) ? `<button class="btn sm" data-close="${c.id}" data-st="resolved">Resolve</button><button class="btn ghost sm" data-release="${c.id}">Hand back</button>` : ''}
      ${['open', 'claimed'].includes(c.status) && edit && (adm || c.status === 'open') ? `<button class="btn ghost sm danger" data-close="${c.id}" data-st="cancelled">Cancel call</button>` : ''}</div></article>`;
  const sec = (t, arr, empty) => `<h2>${t} <span class="pill">${arr.length}</span></h2>${arr.length ? arr.map(card).join('') : `<div class="card empty">${emptyArt()}${empty}</div>`}`;
  return { html: `<div class="row between"><h1>Emergency calls</h1>${can('dispatch.create') ? '<button class="btn" id="newcall">Log a call</button>' : ''}</div>
    <p class="small muted">Fictional calls only. You must be clocked in on duty to take a call. The first person to take a call gets it.</p>
    ${sec('Waiting', open, 'No calls are waiting.')}${sec('Responding', claimed, 'Nobody is out on a call.')}
    <h2>Recently closed</h2>${closed.length ? closed.map(card).join('') : '<p class="muted">Nothing closed yet.</p>'}`,
  after(el) {
    track(setInterval(() => { if (!document.hidden && !document.querySelector('.scrim')) route(); }, 10000));
    const go = async (fn, msg) => { try { await fn(); toast(msg); route(); } catch (e) { toast(e.message, true); route(); } };
    $$('[data-claim]', el).forEach((b) => b.onclick = () => { b.disabled = true; go(() => rpc('claim_call', { p_id: b.dataset.claim }), 'You have the call.'); });
    $$('[data-release]', el).forEach((b) => b.onclick = () => go(() => rpc('release_call', { p_id: b.dataset.release }), 'Call handed back.'));
    $$('[data-close]', el).forEach((b) => b.onclick = () => { const st = b.dataset.st; const m = modal(`<h2>${st === 'resolved' ? 'Resolve' : 'Cancel'} call</h2><form class="stack"><label class="field"><span>${st === 'resolved' ? 'What happened?' : 'Reason'}</span><textarea name="o" maxlength="1000" required></textarea></label><div class="row end"><button type="button" class="btn ghost" data-x>Back</button><button class="btn">Confirm</button></div></form>`, { label: 'Close call' });
      m.el.querySelector('[data-x]').onclick = m.close; m.el.querySelector('form').onsubmit = (e) => { e.preventDefault(); m.close(); go(() => rpc('close_call', { p_id: b.dataset.close, p_status: st, p_outcome: e.target.o.value }), 'Call closed.'); }; });
    const nb = $('#newcall', el); if (nb) nb.onclick = () => { const m = modal(`<h2>Log an emergency call</h2><form class="stack"><label class="field"><span>Where</span><input name="l" required maxlength="120" placeholder="e.g. The Owlery"></label><label class="field"><span>What is happening</span><textarea name="d" maxlength="1000"></textarea></label>
      <div class="row"><label class="field"><span>Urgency</span><select name="u"><option value="low">Low</option><option value="medium" selected>Medium</option><option value="high">High</option><option value="critical">Critical</option></select></label><label class="field grow"><span>Reported by (optional)</span><input name="r" maxlength="80"></label></div><div class="row end"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn">Log call</button></div></form>`, { label: 'Log call', wide: true });
      m.el.querySelector('[data-x]').onclick = m.close; m.el.querySelector('form').onsubmit = async (e) => { e.preventDefault(); const f = e.target; try { await rpc('raise_call', { p_location: f.l.value, p_desc: f.d.value, p_urgency: f.u.value, p_reporter: f.r.value }); m.close(); toast('Call logged.'); route(); } catch (er) { toast(er.message, true); } }; };
  } };
}
