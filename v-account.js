import { sb, rpc, run } from './api.js?v=2';
import { S, can, savePrefs, rankById } from './state.js?v=2';
import { esc, $, $$, toast, modal } from './ui.js?v=2';
import { refresh, route } from './bus.js?v=2';
import { friendly } from './api.js?v=2';

export async function viewAccount() {
  const { data: fs } = await sb.auth.mfa.listFactors(); const factor = fs && fs.totp && fs.totp.find((f) => f.status === 'verified');
  const mine = S.people.filter((p) => p.account_id === S.account.id); const max = +((S.settings.registration || {}).max_profiles_per_account) || 1;
  const th = document.documentElement.dataset.theme, an = S.prefs.animations !== false;
  return { html: `<h1>My account</h1>
  <section class="card"><h2>Appearance</h2><label class="field" style="max-width:260px"><span>Theme</span><select id="th"><option value="light" ${th === 'light' ? 'selected' : ''}>Light (ivory)</option><option value="dark" ${th === 'dark' ? 'selected' : ''}>Dark (walnut)</option></select></label>
   <label class="check"><input type="checkbox" id="an" ${an ? 'checked' : ''}> Decorative animations</label><p class="small muted">Your device's "reduce motion" setting is always respected.</p></section>
  <section class="card"><h2>Password</h2><form class="stack" id="pw" style="max-width:360px"><label class="field"><span>New password (10+ characters)</span><input type="password" name="a" minlength="10" required autocomplete="new-password"></label><label class="field"><span>Repeat it</span><input type="password" name="b" minlength="10" required autocomplete="new-password"></label><div><button class="btn">Change password</button></div></form></section>
  <section class="card"><h2>Two-factor authentication</h2>${factor ? `<p><span class="pill ok">On</span> Your account asks for a code from your authenticator app at every sign-in.</p><button class="btn ghost danger" id="mfaoff">Turn off</button>` : `<p>Add a second step to signing in, using an authenticator app on your phone. Optional, but recommended.</p><button class="btn" id="mfaon">Set up</button>`}</section>
  <section class="card"><h2>My profiles</h2><ul class="timeline">${mine.map((p) => `<li><b>${esc(p.character_name)}</b> <span class="muted">${esc(p.personnel_number)} · ${esc(p.employment_status)}</span> ${p.id === S.me.id ? '<span class="pill ok">Active</span>' : p.employment_status === 'active' ? `<button class="btn ghost sm" data-sw="${p.id}">Switch to this</button>` : ''}</li>`).join('')}</ul>
   ${mine.length < max ? '<button class="btn ghost" id="newp">Request another profile</button>' : `<p class="small muted">You have the maximum number of profiles (${max}).</p>`}</section>
  <section class="card"><h2>Signed in as</h2><p>${esc(S.account.display_name || S.me.character_name)}${S.owner ? ' <span class="pill">Owner</span>' : ''}</p></section>`,
  after(el) {
    $('#th', el).onchange = (e) => { document.documentElement.dataset.theme = e.target.value; try { localStorage.setItem('mdt-theme', e.target.value); } catch (x) { /* cosmetic */ } savePrefs({ theme: e.target.value }); };
    $('#an', el).onchange = (e) => { document.documentElement.dataset.anim = e.target.checked ? 'on' : 'off'; savePrefs({ animations: e.target.checked }); };
    $('#pw', el).onsubmit = async (e) => { e.preventDefault(); const f = e.target; if (f.a.value !== f.b.value) return toast('The passwords do not match.', true); const { error } = await sb.auth.updateUser({ password: f.a.value }); if (error) return toast(friendly(error), true); f.reset(); toast('Password changed.'); rpc('log_event', { act: 'auth.password_changed' }).catch(() => {}); };
    const on = $('#mfaon', el); if (on) on.onclick = async () => {
      const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp' }); if (error) return toast(friendly(error), true);
      const m = modal(`<h2>Set up two-factor</h2><p>Scan this with an authenticator app (any TOTP app), or type the secret in by hand.</p><div style="background:#fff;padding:.6rem;display:inline-block;border-radius:6px"><img src="${esc(data.totp.qr_code)}" alt="QR code" width="180" height="180"></div><p class="small">Secret: <code>${esc(data.totp.secret)}</code></p>
        <form class="stack"><label class="field"><span>Enter the 6-digit code to confirm</span><input name="c" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" required autocomplete="one-time-code"></label><div class="row end"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn">Turn on</button></div></form>`, { label: 'Two-factor setup' });
      m.el.querySelector('[data-x]').onclick = async () => { await sb.auth.mfa.unenroll({ factorId: data.id }); m.close(); };
      m.el.querySelector('form').onsubmit = async (e) => { e.preventDefault(); const r = await sb.auth.mfa.challengeAndVerify({ factorId: data.id, code: e.target.c.value.trim() }); if (r.error) return toast('That code was not accepted.', true); m.close(); toast('Two-factor is on.'); rpc('log_event', { act: 'auth.mfa_enabled' }).catch(() => {}); route(); };
    };
    const off = $('#mfaoff', el); if (off) off.onclick = async () => { const m = modal(`<h2>Turn off two-factor?</h2><form class="stack"><label class="field"><span>Enter a current code to confirm</span><input name="c" inputmode="numeric" maxlength="6" required></label><div class="row end"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn danger">Turn off</button></div></form>`, { label: 'Turn off two-factor' });
      m.el.querySelector('[data-x]').onclick = m.close;
      m.el.querySelector('form').onsubmit = async (e) => { e.preventDefault(); const v = await sb.auth.mfa.challengeAndVerify({ factorId: factor.id, code: e.target.c.value.trim() }); if (v.error) return toast('That code was not accepted.', true); const u = await sb.auth.mfa.unenroll({ factorId: factor.id }); if (u.error) return toast(friendly(u.error), true); m.close(); toast('Two-factor is off.'); rpc('log_event', { act: 'auth.mfa_disabled' }).catch(() => {}); route(); }; };
    $$('[data-sw]', el).forEach((b) => b.onclick = async () => { try { await rpc('switch_profile', { p_personnel: b.dataset.sw }); toast('Switched.'); await refresh(); } catch (e) { toast(e.message, true); } });
    const np = $('#newp', el); if (np) np.onclick = () => { const m = modal(`<h2>Request another profile</h2><p class="small muted">A member of staff must approve it before you can switch to it.</p><form class="stack"><label class="field"><span>Character name</span><input name="n" required minlength="2" maxlength="80"></label><div class="row end"><button type="button" class="btn ghost" data-x>Cancel</button><button class="btn">Request</button></div></form>`, { label: 'Request profile' });
      m.el.querySelector('[data-x]').onclick = m.close; m.el.querySelector('form').onsubmit = async (e) => { e.preventDefault(); try { await rpc('request_profile', { p_name: e.target.n.value }); m.close(); toast('Requested.'); await refresh(); } catch (er) { toast(er.message, true); } }; };
  } };
}
