import { sb, rpc, run, fromEmail } from './api.js?v=3';
import { S, can, canAny, rankById, person, myLevel, effective, rankInScope } from './state.js?v=3';
import { esc, $, $$, fmtDT, fmtDate, ago, toast, modal, confirmDialog, emptyArt, safeColor } from './ui.js?v=3';
import { ACTIONS, RESOURCES, LIVE, permLabel } from './perms.js?v=3';
import { route, refresh, reloadCore } from './bus.js?v=3';

const TABS = () => [
  ['overview', 'Overview', can('settings.view')], ['settings', 'Settings', can('settings.admin')], ['departments', 'Departments', can('departments.admin')],
  ['ranks', 'Ranks and permissions', can('ranks.view') || can('ranks.admin')], ['users', 'Accounts', can('users.view')],
  ['invitations', 'Invitations', can('recruitment.view') || can('recruitment.create')], ['audit', 'Audit ledger', can('audit.view')],
].filter((t) => t[2]);

export async function viewAdmin(tab) {
  const tabs = TABS();
  if (!tabs.length) return { html: '<div class="card"><h2>Administration</h2><p>You do not have access to any administration pages.</p></div>' };
  const cur = tabs.find((t) => t[0] === tab) ? tab : tabs[0][0];
  const body = await ({ overview, settings, departments, ranks, users, invitations, audit }[cur])();
  return { html: `<h1>Administration</h1><nav class="tabs" role="tablist">${tabs.map(([k, l]) => `<a role="tab" href="#/admin/${k}" class="${k === cur ? 'on' : ''}" aria-selected="${k === cur}">${esc(l)}</a>`).join('')}</nav>${body.html}`, after: body.after };
}

async function overview() {
  const h = await rpc('system_health');
  const stat = (n, l) => `<div class="stat"><b>${esc(n)}</b><span>${esc(l)}</span></div>`;
  return { html: `<section class="card"><h2>System health</h2><div class="stats">${stat(h.accounts, 'Accounts')}${stat(h.personnel, 'Personnel profiles')}${stat(h.pending, 'Awaiting approval')}${stat(h.suspended, 'Suspended or revoked')}${stat(h.on_duty, 'On duty now')}${stat(h.open_invitations, 'Open invitations')}</div>
    <p class="small muted">Last audit entry: ${h.last_audit ? esc(fmtDT(h.last_audit)) : 'none'}</p>
    ${can('settings.admin') ? '<div class="row"><button class="btn ghost" id="export">Export data (JSON)</button></div><p class="small muted">The export contains departments, ranks, personnel, service records and announcements. Keep it somewhere safe: it is your backup.</p>' : ''}</section>`,
  after(el) { const b = $('#export', el); if (b) b.onclick = async () => { try {
    const out = { exported_at: new Date().toISOString() };
    for (const t of ['app_settings', 'departments', 'ranks', 'personnel', 'personnel_departments', 'personnel_history', 'announcements']) out[t] = await run(sb.from(t).select('*'));
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' })); a.download = `mdt-export-${new Date().toISOString().slice(0, 10)}.json`; a.click(); URL.revokeObjectURL(a.href); await rpc('log_event', { act: 'data.export' });
  } catch (e) { toast(e.message, true); } }; } };
}

async function settings() {
  const br = S.settings.branding || S.branding, rg = S.settings.registration || {}, sc = S.settings.security || {}, ft = S.settings.features || {};
  return { html: `<form class="card stack" id="sbr"><h2>Branding</h2><label class="field"><span>Name</span><input name="name" value="${esc(br.name)}" maxlength="80" required></label><label class="field"><span>Short name</span><input name="short" value="${esc(br.short)}" maxlength="40"></label>
    <label class="field"><span>Motto</span><input name="motto" value="${esc(br.motto)}" maxlength="80"></label><label class="field"><span>Tagline</span><input name="tagline" value="${esc(br.tagline)}" maxlength="200"></label><div><button class="btn">Save branding</button></div></form>
    <form class="card stack" id="sreg"><h2>Registration</h2><label class="check"><input type="checkbox" name="appr" ${rg.require_approval !== false ? 'checked' : ''}> New accounts must be approved before they can enter</label>
    <label class="field"><span>Profiles allowed per account</span><input type="number" name="max" min="1" max="10" value="${+rg.max_profiles_per_account || 1}"></label><label class="field"><span>Invitations expire after (days)</span><input type="number" name="days" min="1" max="90" value="${+rg.invite_days || 14}"></label><div><button class="btn">Save registration</button></div>
    <p class="small muted">Registration is always by invitation. There is no open sign-up.</p></form>
    <form class="card stack" id="ssec"><h2>Security and features</h2><label class="field"><span>Sign out after inactivity (minutes, 5 to 480)</span><input type="number" name="idle" min="5" max="480" value="${+sc.idle_minutes || 30}"></label>
    <label class="check"><input type="checkbox" name="anim" ${ft.animations !== false ? 'checked' : ''}> Allow decorative animations</label><div><button class="btn">Save</button></div></form>`,
  after(el) {
    const bind = (id, key, build) => { $(id, el).onsubmit = async (e) => { e.preventDefault(); try { await rpc('save_setting', { p_key: key, p_value: build(e.target) }); toast('Saved.'); await reloadCore(); } catch (er) { toast(er.message, true); } }; };
    bind('#sbr', 'branding', (f) => ({ name: f.name.value, short: f.short.value, motto: f.motto.value, tagline: f.tagline.value }));
    bind('#sreg', 'registration', (f) => ({ require_approval: f.appr.checked, max_profiles_per_account: +f.max.value, invite_days: +f.days.value }));
    bind('#ssec', 'security', (f) => ({ idle_minutes: +f.idle.value }));
    $('#ssec', el).addEventListener('submit', async (e) => { try { await rpc('save_setting', { p_key: 'features', p_value: { ...ft, animations: e.target.anim.checked } }); } catch (er) { /* reported above */ } });
  } };
}

async function departments() {
  return { html: `<section class="card"><div class="row between"><h2>Departments</h2><button class="btn" id="newd">New department</button></div><table><thead><tr><th></th><th>Name</th><th>Description</th><th>Staff</th><th></th></tr></thead><tbody>${S.departments.map((d) => `<tr style="${d.archived ? 'opacity:.6' : ''}"><td>${esc(d.icon)}</td><td><b>${esc(d.name)}</b>${d.archived ? ' <span class="pill">Archived</span>' : ''}</td><td>${esc(d.description)}</td><td>${S.pdeps.filter((x) => x.department_id === d.id).length}</td><td><button class="btn ghost sm" data-d="${d.id}">Edit</button></td></tr>`).join('')}</tbody></table></section>`,
  after(el) {
    const edit = (d) => {
      const m = modal(`<h2>${d ? 'Edit' : 'New'} department</h2><form class="stack"><label class="field"><span>Name</span><input name="n" value="${esc(d ? d.name : '')}" required maxlength="60"></label><label class="field"><span>Description</span><textarea name="d" maxlength="600">${esc(d ? d.description : '')}</textarea></label>
        <div class="row"><label class="field"><span>Icon</span><input name="i" value="${esc(d ? d.icon : '⚕')}" maxlength="8" style="width:5rem"></label><label class="field"><span>Colour</span><input type="color" name="c" value="${safeColor(d && d.color, '#6b1d2a')}"></label><label class="field"><span>Order</span><input type="number" name="s" value="${d ? d.sort : 100}" style="width:6rem"></label></div>
        ${d ? `<label class="check"><input type="checkbox" name="a" ${d.archived ? 'checked' : ''}> Archived (hidden from new assignments)</label>` : ''}<div class="row end"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn">Save</button></div></form>`, { label: 'Department' });
      m.el.querySelector('[data-x]').onclick = m.close;
      m.el.querySelector('form').onsubmit = async (e) => { e.preventDefault(); const f = e.target; try { await rpc('save_department', { p_id: d ? d.id : null, p_name: f.n.value, p_desc: f.d.value, p_color: f.c.value, p_icon: f.i.value, p_sort: +f.s.value, p_archived: f.a ? f.a.checked : false }); m.close(); toast('Saved.'); await refresh(); } catch (er) { toast(er.message, true); } };
    };
    $('#newd', el).onclick = () => edit(null); $$('[data-d]', el).forEach((b) => b.onclick = () => edit(S.departments.find((x) => x.id === b.dataset.d)));
  } };
}

async function ranks() {
  const admin = can('ranks.admin');
  return { html: `<section class="card"><div class="row between"><h2>Ranks</h2>${admin ? '<button class="btn" id="newr">New rank</button>' : ''}</div>
    <p class="small muted">You can only create or edit ranks below your own level, and only grant powers you hold yourself. The database enforces this.</p>
    <table><thead><tr><th>Rank</th><th>Level</th><th>Inherits</th><th>Powers</th><th>People</th><th></th></tr></thead><tbody>${S.ranks.map((r) => `<tr style="${r.archived ? 'opacity:.6' : ''}"><td><span class="pill rank" style="--rc:${safeColor(r.color)}">${esc(r.insignia)} ${esc(r.name)}</span></td><td>${r.level}</td><td>${r.inherits_from && rankById(r.inherits_from) ? esc(rankById(r.inherits_from).name) : '-'}</td><td>${effective(r.id).length}</td><td>${S.people.filter((p) => p.rank_id === r.id).length}</td><td>${admin ? (rankInScope(r) ? `<button class="btn ghost sm" data-r="${r.id}">Edit</button>` : '<span class="small muted">Above your authority</span>') : ''}</td></tr>`).join('')}</tbody></table></section>`,
  after(el) {
    const edit = (r) => {
      const grantable = (k) => S.owner || S.perms.includes(k);
      const own = new Set(r ? r.permissions : []);
      const m = modal(`<h2>${r ? 'Edit' : 'New'} rank</h2><form class="stack"><div class="row"><label class="field grow"><span>Name</span><input name="n" value="${esc(r ? r.name : '')}" required maxlength="60"></label><label class="field"><span>Insignia</span><input name="i" value="${esc(r ? r.insignia : '✦')}" maxlength="8" style="width:5rem"></label><label class="field"><span>Colour</span><input type="color" name="c" value="${safeColor(r && r.color)}"></label></div>
        <label class="field"><span>Description</span><input name="d" value="${esc(r ? r.description : '')}" maxlength="600"></label>
        <div class="row"><label class="field"><span>Level (must be below your own: ${S.owner ? 'any' : myLevel() - 1 + ' at most'})</span><input type="number" name="l" min="0" max="${S.owner ? 999 : myLevel() - 1}" value="${r ? r.level : 10}" required></label>
        <label class="field"><span>Inherits powers from</span><select name="h"><option value="">Nothing</option>${S.ranks.filter((x) => (!r || x.id !== r.id) && rankInScope(x)).map((x) => `<option value="${x.id}" ${r && r.inherits_from === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label></div>
        <h3>Permission matrix</h3><p class="small muted">Greyed boxes are powers you do not hold, so you cannot grant them. Rows marked "later" take effect when that part of the system is released.</p>
        <div style="overflow:auto"><table class="matrix"><thead><tr><th>Area</th>${ACTIONS.map(([, l]) => `<th>${l}</th>`).join('')}</tr></thead><tbody>${RESOURCES.map(([k, l, d]) => `<tr><th scope="row" title="${esc(d)}">${esc(l)}${LIVE.has(k) ? '' : ' <small class="muted">(later)</small>'}</th>${ACTIONS.map(([a]) => { const key = k + '.' + a; return `<td><input type="checkbox" name="p" value="${key}" aria-label="${esc(permLabel(key))}" ${own.has(key) ? 'checked' : ''} ${grantable(key) || own.has(key) && false ? '' : 'disabled'}></td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
        ${r ? `<label class="check"><input type="checkbox" name="a" ${r.archived ? 'checked' : ''}> Archived</label>` : ''}
        <div class="row between"><div>${r ? '<button type="button" class="btn danger ghost" data-del>Delete rank</button>' : ''}</div><div class="row"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn">Save rank</button></div></div></form>`, { label: 'Rank', wide: true });
      m.el.querySelector('[data-x]').onclick = m.close;
      const del = m.el.querySelector('[data-del]'); if (del) del.onclick = async () => { if (await confirmDialog('Delete rank', `Delete ${r.name}? This only works if nobody holds it.`, 'Delete', true)) { try { await rpc('delete_rank', { p_id: r.id }); m.close(); toast('Deleted.'); await refresh(); } catch (er) { toast(er.message, true); } } };
      m.el.querySelector('form').onsubmit = async (e) => { e.preventDefault(); const f = e.target;
        // Keep powers the editor cannot see or grant (so editing a rank never silently strips them) only when they already held them; the database re-checks.
        const picked = $$('input[name=p]:checked', f).map((i) => i.value);
        try { await rpc('save_rank', { p_id: r ? r.id : null, p_name: f.n.value, p_desc: f.d.value, p_color: f.c.value, p_insignia: f.i.value, p_level: +f.l.value, p_department: null, p_inherits: f.h.value || null, p_permissions: picked, p_archived: f.a ? f.a.checked : false }); m.close(); toast('Rank saved.'); await refresh(); } catch (er) { toast(er.message, true); } };
    };
    const nb = $('#newr', el); if (nb) nb.onclick = () => edit(null); $$('[data-r]', el).forEach((b) => b.onclick = () => edit(S.ranks.find((x) => x.id === b.dataset.r)));
  } };
}

async function users() {
  const rows = await rpc('admin_list_accounts');
  const apps = S.people.filter((p) => p.employment_status === 'applicant');
  const canAppr = can('recruitment.approve'), canAdm = can('users.admin');
  const pill = (s) => `<span class="pill ${s === 'active' ? 'ok' : s === 'pending' ? 'warn' : 'bad'}">${esc(s)}</span>`;
  return { html: `${apps.length && canAppr ? `<section class="card"><h2>Profile requests</h2><table><tbody>${apps.map((p) => `<tr><td><b>${esc(p.character_name)}</b> <small class="muted">${esc(p.personnel_number)}</small></td><td><button class="btn sm" data-pp="${p.id}">Review</button></td></tr>`).join('')}</tbody></table></section>` : ''}<section class="card"><h2>Accounts</h2><table><thead><tr><th>Name</th><th>Username</th><th>Status</th><th>Joined</th><th>Last sign-in</th><th></th></tr></thead><tbody>${rows.map((a) => `<tr><td><b>${esc(a.display_name || (a.profiles[0] || {}).name || '-')}</b>${a.is_owner ? ' <span class="pill">Owner</span>' : ''}<br><small class="muted">${a.profiles.map((p) => esc(p.name + ' (' + p.number + (p.status !== 'active' ? ', ' + p.status : '') + ')')).join('; ')}</small></td><td>${esc(fromEmail(a.email))}</td><td>${pill(a.status)}${a.status_reason ? `<br><small>${esc(a.status_reason)}</small>` : ''}</td><td>${esc(fmtDate(a.created_at))}</td><td>${a.last_sign_in_at ? esc(ago(a.last_sign_in_at)) : 'never'}</td>
    <td>${a.is_owner ? '' : [a.status === 'pending' && canAppr ? `<button class="btn sm" data-ap="${a.id}">Approve</button>` : '', canAdm && ['active'].includes(a.status) ? `<button class="btn ghost sm" data-st="suspended" data-id="${a.id}">Suspend</button><button class="btn ghost danger sm" data-st="revoked" data-id="${a.id}">Revoke</button>` : '', canAdm && ['suspended', 'revoked'].includes(a.status) ? `<button class="btn ghost sm" data-st="active" data-id="${a.id}">Reinstate</button>` : ''].join(' ')}</td></tr>`).join('')}</tbody></table></section>`,
  after(el) {
    $$('[data-pp]', el).forEach((b) => b.onclick = () => { const rs = S.ranks.filter((r) => !r.archived && rankInScope(r));
      const m = modal(`<h2>Approve profile</h2><form class="stack"><label class="field"><span>Rank</span><select name="r">${rs.map((r) => `<option value="${r.id}">${esc(r.name)}</option>`).join('')}</select></label><label class="field"><span>Department</span><select name="d"><option value="">None</option>${S.departments.filter((d) => !d.archived).map((d) => `<option value="${d.id}">${esc(d.name)}</option>`).join('')}</select></label><div class="row end"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn">Approve</button></div></form>`, { label: 'Approve profile' });
      m.el.querySelector('[data-x]').onclick = m.close;
      m.el.querySelector('form').onsubmit = async (e) => { e.preventDefault(); try { await rpc('approve_profile', { p_personnel: b.dataset.pp, p_rank: e.target.r.value, p_department: e.target.d.value || null }); m.close(); toast('Approved.'); await refresh(); } catch (er) { toast(er.message, true); } }; });
    $$('[data-ap]', el).forEach((b) => b.onclick = async () => { try { await rpc('approve_account', { p_id: b.dataset.ap }); toast('Approved.'); await refresh(); } catch (e) { toast(e.message, true); } });
    $$('[data-st]', el).forEach((b) => b.onclick = () => {
      const st = b.dataset.st; const m = modal(`<h2>${st === 'active' ? 'Reinstate' : st === 'suspended' ? 'Suspend' : 'Revoke'} account</h2><form class="stack"><label class="field"><span>Reason${st === 'active' ? ' (optional)' : ''}</span><input name="r" maxlength="300" ${st === 'active' ? '' : 'required'}></label><div class="row end"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn ${st === 'active' ? '' : 'danger'}">Confirm</button></div></form>`, { label: 'Account status' });
      m.el.querySelector('[data-x]').onclick = m.close;
      m.el.querySelector('form').onsubmit = async (e) => { e.preventDefault(); try { await rpc('set_account_status', { p_id: b.dataset.id, p_status: st, p_reason: e.target.r.value }); m.close(); toast('Updated.'); await refresh(); } catch (er) { toast(er.message, true); } };
    });
  } };
}

async function invitations() {
  const rows = await run(sb.from('invitations').select('*').eq('founder', false).order('created_at', { ascending: false }).limit(100));
  const state = (i) => i.used_at ? ['used', 'ok'] : i.revoked_at ? ['revoked', 'bad'] : new Date(i.expires_at) < new Date() ? ['expired', 'bad'] : ['open', 'warn'];
  const mk = can('recruitment.create');
  return { html: `<section class="card"><div class="row between"><h2>Invitations</h2>${mk ? '<button class="btn" id="newi">Create invitation</button>' : ''}</div><table><thead><tr><th>Code</th><th>Rank</th><th>Department</th><th>Note</th><th>Expires</th><th>State</th><th></th></tr></thead><tbody>${rows.map((i) => { const [s, c] = state(i); return `<tr><td><code>${esc(i.code)}</code> ${s === 'open' ? `<button class="btn ghost sm" data-copy="${esc(i.code)}">Copy link</button>` : ''}</td><td>${i.rank_id && rankById(i.rank_id) ? esc(rankById(i.rank_id).name) : '-'}</td><td>${i.department_id && S.departments.find((d) => d.id === i.department_id) ? esc(S.departments.find((d) => d.id === i.department_id).name) : '-'}</td><td>${esc(i.note)}</td><td>${esc(fmtDate(i.expires_at))}</td><td><span class="pill ${c}">${s}</span></td><td>${s === 'open' && mk ? `<button class="btn ghost sm" data-rv="${i.id}">Revoke</button>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="7" class="muted">No invitations yet.</td></tr>'}</tbody></table></section>`,
  after(el) {
    $$('[data-copy]', el).forEach((b) => b.onclick = async () => { const u = `${location.origin}${location.pathname}?invite=${b.dataset.copy}`; try { await navigator.clipboard.writeText(u); toast('Link copied.'); } catch (e) { prompt('Copy this link', u); } });
    $$('[data-rv]', el).forEach((b) => b.onclick = async () => { try { await rpc('revoke_invitation', { p_id: b.dataset.rv }); toast('Revoked.'); route(); } catch (e) { toast(e.message, true); } });
    const nb = $('#newi', el); if (nb) nb.onclick = () => {
      const rs = S.ranks.filter((r) => !r.archived && rankInScope(r));
      const m = modal(`<h2>Create invitation</h2><form class="stack"><label class="field"><span>Starting rank</span><select name="r"><option value="">Default</option>${rs.map((r) => `<option value="${r.id}">${esc(r.name)}</option>`).join('')}</select></label>
        <label class="field"><span>Department</span><select name="d"><option value="">None</option>${S.departments.filter((d) => !d.archived).map((d) => `<option value="${d.id}">${esc(d.name)}</option>`).join('')}</select></label>
        <label class="field"><span>Note (who is it for?)</span><input name="n" maxlength="200"></label><label class="field"><span>Valid for (days)</span><input type="number" name="t" min="1" max="90" value="${+(S.settings.registration || {}).invite_days || 14}"></label><div class="row end"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn">Create</button></div></form>`, { label: 'Create invitation' });
      m.el.querySelector('[data-x]').onclick = m.close;
      m.el.querySelector('form').onsubmit = async (e) => { e.preventDefault(); const f = e.target; try { const code = await rpc('create_invitation', { p_rank: f.r.value || null, p_department: f.d.value || null, p_note: f.n.value, p_days: +f.t.value });
        m.el.innerHTML = `<h2>Invitation created</h2><p>Give this link or code to the person:</p><p><code style="font-size:1.2rem">${esc(code)}</code></p><p class="small muted">${esc(location.origin + location.pathname)}?invite=${esc(code)}</p><div class="row end"><button class="btn" id="done">Done</button></div>`; $('#done', m.el).onclick = () => { m.close(); route(); }; } catch (er) { toast(er.message, true); } };
    };
  } };
}

let auditPage = 0; const PAGE = 50;
async function audit() {
  const rows = await run(sb.from('audit_log').select('*').order('id', { ascending: false }).range(auditPage * PAGE, auditPage * PAGE + PAGE));
  const more = rows.length > PAGE; const list = rows.slice(0, PAGE);
  return { html: `<section class="card"><h2>Audit ledger</h2><p class="small muted">Append-only. Entries cannot be edited or deleted by anyone, including the owner.</p><table><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Detail</th></tr></thead><tbody>${list.map((a) => `<tr><td>${esc(fmtDT(a.at))}</td><td>${esc(a.actor_name || 'system')}</td><td><code>${esc(a.action)}</code></td><td class="small">${esc(a.entity)} ${esc(a.entity_id ? a.entity_id.slice(0, 8) : '')} ${a.detail && Object.keys(a.detail).length ? `<br><span class="muted">${esc(JSON.stringify(a.detail).slice(0, 200))}</span>` : ''}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Nothing recorded.</td></tr>'}</tbody></table>
    <div class="row between"><button class="btn ghost sm" id="prev" ${auditPage ? '' : 'disabled'}>Newer</button><button class="btn ghost sm" id="next" ${more ? '' : 'disabled'}>Older</button></div></section>`,
  after(el) { $('#prev', el).onclick = () => { auditPage = Math.max(0, auditPage - 1); route(); }; $('#next', el).onclick = () => { auditPage++; route(); }; } };
}
