// Shared hooks so view modules never import main.js (importing it with a different URL would start a second copy of the app).
const timers = [];
const hooks = { route: () => {}, refresh: async () => {}, reloadCore: async () => {} };
export const setHooks = (h) => Object.assign(hooks, h);
export const route = (...a) => hooks.route(...a);
export const refresh = (...a) => hooks.refresh(...a);
export const reloadCore = (...a) => hooks.reloadCore(...a);
export const track = (id) => { timers.push(id); return id; };
export const clearTimers = () => { while (timers.length) clearInterval(timers.pop()); };
