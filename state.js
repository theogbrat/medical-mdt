import { sb, rpc, run, portraitUrl } from './api.js?v=2';
export const S = { account: null, me: null, perms: [], owner: false, ranks: [], departments: [], people: [], pdeps: [], settings: {}, branding: { name: 'Medical Department', short: 'Medical Department', motto: 'Sanatio et Cura', tagline: '' }, prefs: {} };
export const can = (k) => S.owner || S.perms.includes(k);
export const canAny = (...ks) => ks.some(can);
export const rankById = (id) => S.ranks.find((r) => r.id === id);
export const person = (id) => S.people.find((p) => p.id === id);
export const deptById = (id) => S.departments.find((d) => d.id === id);
export const deptsOf = (pid) => S.pdeps.filter((x) => x.personnel_id === pid).sort((a, b) => b.is_primary - a.is_primary).map((x) => deptById(x.department_id)).filter(Boolean);
export const portrait = (p) => (p && p.portrait_path ? portraitUrl(p.portrait_path) : '');
export const myLevel = () => (S.owner ? 1e6 : (rankById(S.me && S.me.rank_id) || { level: 0 }).level);
// A rank the signed-in person may hand out: below their own level and within their own powers (the database checks again).
export function rankInScope(r) {
  if (S.owner) return true;
  const eff = effective(r.id);
  return r.level < myLevel() && eff.every((p) => S.perms.includes(p));
}
export function effective(rid) {
  const seen = new Set(), out = new Set(); let r = rankById(rid);
  while (r && !seen.has(r.id) && seen.size < 10) { seen.add(r.id); r.permissions.forEach((p) => out.add(p)); r = rankById(r.inherits_from); }
  return [...out];
}
export async function loadAccount(uid) {
  const rows = await run(sb.from('accounts').select('*').eq('id', uid));
  S.account = rows[0] || null; S.owner = !!(S.account && S.account.is_owner); S.prefs = (S.account && S.account.prefs) || {};
  return S.account;
}
export async function loadCore() {
  const [ranks, departments, people, pdeps, settings, perms] = await Promise.all([
    run(sb.from('ranks').select('*').order('level', { ascending: false })),
    run(sb.from('departments').select('*').order('sort')),
    run(sb.from('personnel').select('*').order('character_name')),
    run(sb.from('personnel_departments').select('*')),
    run(sb.from('app_settings').select('*')),
    rpc('my_perms'),
  ]);
  S.ranks = ranks; S.departments = departments; S.people = people; S.pdeps = pdeps; S.perms = perms || [];
  S.settings = Object.fromEntries(settings.map((s) => [s.key, s.value]));
  if (S.settings.branding) S.branding = S.settings.branding;
  S.me = people.find((p) => p.id === S.account.active_personnel_id) || null;
}
export async function savePrefs(patch) {
  S.prefs = { ...S.prefs, ...patch };
  try { await rpc('set_prefs', { p_prefs: S.prefs }); } catch (e) { /* preferences are cosmetic */ }
}
