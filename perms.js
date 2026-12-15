// The permission catalogue. Keys are "resource.action". The database holds the same list (valid_perm) and enforces it.
export const ACTIONS = [['view', 'View'], ['create', 'Create'], ['edit', 'Edit'], ['approve', 'Approve'], ['archive', 'Archive'], ['admin', 'Administer']];
// [key, label, what it governs in the live phases]
export const RESOURCES = [
  ['patients', 'Patient records', 'Later phase.'],
  ['confidential', 'Confidential records', 'Later phase.'],
  ['dispatch', 'Emergency dispatch', 'Later phase.'],
  ['wards', 'Hospital admissions and wards', 'Later phase.'],
  ['pharmacy', 'Pharmaceutical inventory', 'Later phase.'],
  ['potions', 'Potion approvals', 'Later phase.'],
  ['research', 'Research projects', 'Later phase.'],
  ['staff', 'Staff records', 'view: see staff notes and duty history. create: record commendations. edit: edit profiles, departments and notes. admin: correct duty records.'],
  ['recruitment', 'Recruitment', 'view: see invitations. create: issue and revoke invitations. approve: approve new accounts and profiles.'],
  ['promotions', 'Promotions and demotions', 'edit: change a person\'s rank.'],
  ['discipline', 'Disciplinary records', 'view: read disciplinary history. create: issue warnings. approve: suspend, dismiss, reinstate.'],
  ['finance', 'Financial management', 'Later phase.'],
  ['incidents', 'Incident reports', 'Later phase.'],
  ['training', 'Training and qualifications', 'create: award qualifications.'],
  ['announcements', 'Announcements', 'create: post. edit: pin, archive, see all. approve: post emergency alerts.'],
  ['analytics', 'Analytics', 'Later phase.'],
  ['audit', 'Audit ledger', 'view: read the audit ledger.'],
  ['settings', 'Application settings', 'view: see system health. admin: branding, registration and security settings, data export.'],
  ['ranks', 'Ranks and permissions', 'view: see ranks. admin: create and edit ranks (only within your own level and powers).'],
  ['departments', 'Departments', 'admin: create and edit departments.'],
  ['users', 'User accounts', 'view: see accounts. admin: suspend, revoke and reinstate accounts.'],
];
export const LIVE = new Set(['staff', 'recruitment', 'promotions', 'discipline', 'training', 'announcements', 'audit', 'settings', 'ranks', 'departments', 'users']);
export const permLabel = (k) => { const [r, a] = k.split('.'); const R = RESOURCES.find((x) => x[0] === r); const A = ACTIONS.find((x) => x[0] === a); return `${R ? R[1] : r}: ${A ? A[1] : a}`; };
