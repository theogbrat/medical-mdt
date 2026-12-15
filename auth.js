import { sb, rpc, friendly, configured, toEmail, USER_RE } from './api.js?v=2';
import { esc, $, seal, sprig, flourish, toast } from './ui.js?v=2';
import { S } from './state.js?v=2';

const app = () => $('#app');
function frame(inner, b) {
  app().innerHTML = `<div class="gate"><div class="sprig l">${sprig()}</div><div class="sprig r">${sprig()}</div>
  <main class="panel"><div class="seal">${seal('g')}</div><h1>${esc(b.name)}</h1><p class="motto">${esc(b.motto || '')}</p>${flourish()}${inner}</main></div>`;
}
export function setupNeeded() {
  frame(`<div class="msg err"><b>This application is not connected yet.</b></div>
  <p>Open <code>config.js</code> in the repository and fill in the <b>URL</b> and <b>anon key</b> of this application's own Supabase project. See <code>SETUP.md</code>.</p>`, S.branding);
}
export function fatal(msg) { frame(`<div class="msg err">${esc(msg)}</div><button class="btn" id="reload">Try again</button>`, S.branding); $('#reload').onclick = () => location.reload(); }

export async function showLogin(notice, mode = 'login') {
  let b = S.branding;
  try { const pb = await rpc('public_settings'); if (pb && pb.name) { b = pb; S.branding = pb; } } catch (e) { /* branding is optional here */ }
  document.title = b.short || b.name;
  const prefill = new URLSearchParams(location.search).get('invite') || '';
  frame(`<nav class="tabs" role="tablist"><a role="tab" data-mode="login">Sign in</a><a role="tab" data-mode="register">Join with invitation</a><a role="tab" data-mode="forgot">Forgot password?</a></nav>
    <div id="msg" role="alert">${notice ? `<div class="msg">${esc(notice)}</div>` : ''}</div><div id="form"></div>`, b);
  const forms = {
    login: `<form id="f" class="stack"><label class="field"><span>Username</span><input type="text" name="username" autocomplete="username" autocapitalize="none" required></label>
      <label class="field"><span>Password</span><input type="password" name="password" autocomplete="current-password" required></label>
      <button class="btn" style="width:100%;justify-content:center">Sign in</button></form>`,
    register: `<form id="f" class="stack"><p class="small muted">Registration is by invitation only. Enter the code a member of staff gave you.</p>
      <label class="field"><span>Invitation code</span><input type="text" name="code" value="${esc(prefill)}" autocomplete="off" required maxlength="20"><small id="inv"></small></label>
      <label class="field"><span>Character name (in-character)</span><input type="text" name="cname" required minlength="2" maxlength="80"></label>
      <label class="field"><span>Choose a username (for signing in)</span><input type="text" name="username" autocomplete="username" autocapitalize="none" required minlength="3" maxlength="30"><small>3 to 30 letters, numbers, dots, dashes or underscores. No email needed.</small></label>
      <label class="field"><span>Password</span><input type="password" name="password" autocomplete="new-password" required minlength="10"><small>At least 10 characters.</small></label>
      <p class="small muted">Write your password down somewhere safe: there is no email recovery. Do not enter real-world medical or personal information. Everything here is fictional roleplay.</p>
      <button class="btn" style="width:100%;justify-content:center">Create account</button></form>`,
    forgot: `<div class="stack"><p>There is no email reset, because nobody signs up with a real email.</p><p>Ask the owner of the system to reset your password. Once you are signed in you can change it yourself under <b>My account</b>.</p></div>`,
  };
  const msg = (t, cls = 'err') => { $('#msg').innerHTML = t ? `<div class="msg ${cls}">${esc(t)}</div>` : ''; };
  function draw(m) {
    $('#form').innerHTML = forms[m];
    document.querySelectorAll('.tabs a').forEach((a) => { a.classList.toggle('on', a.dataset.mode === m); a.tabIndex = 0; });
    if (m === 'forgot') return; const f = $('#f'); const first = f.querySelector('input'); first && first.focus();
    if (m === 'register') {
      const code = f.elements.code; let t;
      const check = async () => { const v = code.value.trim(); if (v.length < 6) { $('#inv').textContent = ''; return; }
        try { const r = await rpc('check_invite', { p_code: v }); $('#inv').textContent = r.valid ? `Valid invitation${r.rank ? ' for ' + r.rank : ''}${r.department ? ' in ' + r.department : ''}.` : 'This code is not valid, or has been used.'; } catch (e) { /* ignore */ } };
      code.addEventListener('input', () => { clearTimeout(t); t = setTimeout(check, 350); }); if (code.value) check();
    }
    f.addEventListener('submit', async (e) => {
      e.preventDefault(); const d = Object.fromEntries(new FormData(f)); const btn = f.querySelector('button'); btn.disabled = true; msg('');
      try {
        if (m === 'login') {
          const { error } = await sb.auth.signInWithPassword({ email: toEmail(d.username), password: d.password });
          if (error) throw error; /* main.js reacts to the session */
        } else if (m === 'register') {
          const uname = d.username.trim().toLowerCase(); if (!USER_RE.test(uname)) throw new Error('That username is not allowed. Use 3 to 30 letters, numbers, dots, dashes or underscores.');
          const { data, error } = await sb.auth.signUp({ email: toEmail(uname), password: d.password, options: { data: { invite_code: d.code.trim(), character_name: d.cname.trim() } } });
          if (error) throw error;
          if (!data.session) { msg('Account created. You can now sign in. If approval is required, a member of staff must approve you first.', 'ok'); f.reset(); }
        } else {
          /* no email reset */
        }
      } catch (err) { msg(friendly(err)); }
      btn.disabled = false;
    });
  }
  document.querySelectorAll('.tabs a').forEach((a) => { a.onclick = () => { msg(''); draw(a.dataset.mode); }; a.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') a.click(); }; });
  draw(mode);
}

export function showRecovery() {
  frame(`<h2 style="text-align:center">Choose a new password</h2><div id="msg"></div><form id="f" class="stack">
    <label class="field"><span>New password</span><input type="password" name="p1" minlength="10" required autocomplete="new-password"></label>
    <label class="field"><span>Repeat it</span><input type="password" name="p2" minlength="10" required autocomplete="new-password"></label>
    <button class="btn" style="width:100%;justify-content:center">Save password</button></form>`, S.branding);
  $('#f').addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target;
    if (f.p1.value !== f.p2.value) { $('#msg').innerHTML = '<div class="msg err">The two passwords do not match.</div>'; return; }
    const { error } = await sb.auth.updateUser({ password: f.p1.value });
    if (error) { $('#msg').innerHTML = `<div class="msg err">${esc(friendly(error))}</div>`; return; }
    toast('Password changed.'); history.replaceState(null, '', location.pathname); location.reload();
  });
}

export function showStatus(account) {
  const map = { pending: ['Awaiting approval', 'Your account has been created and is waiting for a member of the department to approve it. You will be able to sign in once it is approved.'],
    suspended: ['Account suspended', 'Your access has been suspended.'], revoked: ['Access withdrawn', 'Your access to this system has been withdrawn.'] };
  const [t, d] = map[account.status] || ['Not available', 'This account cannot be used right now.'];
  frame(`<h2 style="text-align:center">${esc(t)}</h2><p>${esc(d)}</p>${account.status_reason ? `<div class="msg"><b>Reason:</b> ${esc(account.status_reason)}</div>` : ''}
    <button class="btn ghost" id="out" style="width:100%;justify-content:center">Sign out</button>`, S.branding);
  $('#out').onclick = () => sb.auth.signOut();
}
export function showNoProfile() {
  frame(`<h2 style="text-align:center">No active personnel profile</h2><p>Your account is active, but none of your personnel profiles is currently active. A member of staff may need to approve or reinstate it.</p>
    <button class="btn ghost" id="out" style="width:100%;justify-content:center">Sign out</button>`, S.branding);
  $('#out').onclick = () => sb.auth.signOut();
}

export async function showMfa() {
  const { data: fs } = await sb.auth.mfa.listFactors();
  const factor = (fs && fs.totp && fs.totp[0]);
  if (!factor) { return false; }
  frame(`<h2 style="text-align:center">Two-factor code</h2><p class="small muted">Enter the 6-digit code from your authenticator app.</p><div id="msg"></div>
    <form id="f" class="stack"><label class="field"><span>Code</span><input type="text" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" name="code" autocomplete="one-time-code" required></label>
    <button class="btn" style="width:100%;justify-content:center">Verify</button></form><button class="btn ghost" id="out" style="width:100%;justify-content:center;margin-top:.5rem">Sign out</button>`, S.branding);
  $('#out').onclick = () => sb.auth.signOut();
  return new Promise((resolve) => {
    $('#f').addEventListener('submit', async (e) => {
      e.preventDefault();
      const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: factor.id, code: e.target.code.value.trim() });
      if (error) { $('#msg').innerHTML = `<div class="msg err">That code was not accepted. Try the next one.</div>`; return; }
      resolve(true);
    });
  });
}

export function showOnboarding(me, portraitUpload) {
  frame(`<h2 style="text-align:center">Welcome. Complete your profile.</h2><p class="small muted">This is your in-character personnel profile. You can change it later.</p><div id="msg"></div>
    <form id="f" class="stack"><label class="field"><span>Character name</span><input type="text" name="name" value="${esc(me.character_name)}" required minlength="2" maxlength="80"></label>
    <label class="field"><span>Specialisation</span><input type="text" name="spec" value="${esc(me.specialisation)}" maxlength="80" placeholder="e.g. Burns and curses, Herbology"></label>
    <label class="field"><span>Short biography</span><textarea name="bio" maxlength="3000" placeholder="A few lines about who you are in the world.">${esc(me.bio)}</textarea></label>
    <label class="field"><span>Portrait (optional, JPEG, PNG or WebP, up to 2 MB)</span><input type="file" name="pic" accept="image/jpeg,image/png,image/webp"></label>
    <button class="btn" style="width:100%;justify-content:center">Enter the department</button></form>`, S.branding);
  return new Promise((resolve) => {
    $('#f').addEventListener('submit', async (e) => {
      e.preventDefault(); const f = e.target; const btn = f.querySelector('button'); btn.disabled = true;
      try {
        let path = null; const file = f.pic.files[0]; if (file) path = await portraitUpload(me.id, file);
        await rpc('complete_onboarding', { p_name: f.name.value, p_spec: f.spec.value, p_bio: f.bio.value, p_portrait: path });
        resolve(true);
      } catch (err) { $('#msg').innerHTML = `<div class="msg err">${esc(friendly(err))}</div>`; btn.disabled = false; }
    });
  });
}
