// Talks to this application's OWN Supabase project. Nothing here ever touches another project.
export const CFG = window.MDT_CONFIG || {};
export const configured = !!(CFG.url && CFG.anonKey && /^https:\/\/.+/.test(CFG.url));
export const sb = configured
  ? window.supabase.createClient(CFG.url, CFG.anonKey, { auth: { storageKey: 'mdt-medical-auth', flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  : null;

export function friendly(e) {
  const m = (e && (e.message || e.error_description || e.msg)) || 'Something went wrong.';
  if (/Database error saving new user/i.test(m)) return 'That invitation code is not valid, or has already been used.';
  if (/Invalid login credentials/i.test(m)) return 'Those details are not right. Check your email and password.';
  if (/Email not confirmed/i.test(m)) return 'Please confirm your email first (check your inbox), then sign in.';
  if (/already registered|already been registered/i.test(m)) return 'That email is already registered. Try signing in.';
  if (/permission denied|row-level security/i.test(m)) return 'You do not have permission to do that.';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Could not reach the server. Check your connection.';
  return m;
}
export async function rpc(name, args = {}) { const { data, error } = await sb.rpc(name, args); if (error) throw new Error(friendly(error)); return data; }
export async function run(q) { const { data, error } = await q; if (error) throw new Error(friendly(error)); return data; }
export const portraitUrl = (path) => (path ? sb.storage.from('portraits').getPublicUrl(path).data.publicUrl : '');
export async function uploadPortrait(personnelId, file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Portraits must be JPEG, PNG or WebP.');
  if (file.size > 2 * 1024 * 1024) throw new Error('That picture is over 2 MB. Please choose a smaller one.');
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const path = `${personnelId}/${Date.now()}.${ext}`;
  const { error } = await sb.storage.from('portraits').upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new Error(friendly(error));
  return path;
}

// People sign in with a USERNAME, not a real email. Behind the scenes it becomes a made-up address that can never receive mail.
export const USER_RE = /^[a-z0-9._-]{3,30}$/;
export const toEmail = (u) => String(u || '').trim().toLowerCase() + '@mdt.invalid';
export const fromEmail = (e) => String(e || '').replace(/@mdt\.invalid$/, '');
