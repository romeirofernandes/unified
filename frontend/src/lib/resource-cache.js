import { apiRequest } from "./api.js";

const cache = new Map();
const pending = new Map();
const versions = new Map();
const watchers = new Map();
const lifetime = 30000;
const keyFor = (path, uid) => `${uid}:${path}`;
// Screens showing a resource follow changes made elsewhere: new data, or null when it has to be read again.
export function watchResource(path, uid, onChange) {
  const key = keyFor(path, uid);
  const group = watchers.get(key) || new Set();
  watchers.set(key, group.add(onChange));
  return () => { group.delete(onChange); if (!group.size && watchers.get(key) === group) watchers.delete(key); };
}
function notify(key, entry) { for (const onChange of [...(watchers.get(key) || [])]) onChange(entry); }
function forget(key, quiet) {
  cache.delete(key); pending.delete(key);
  versions.set(key, (versions.get(key) || 0) + 1);
  if (!quiet) notify(key, null);
}
export function readResource(path, uid) { return uid ? cache.get(keyFor(path, uid)) : undefined; }
export function cacheResource(path, uid, data) {
  if (!uid) return;
  const key = keyFor(path, uid);
  versions.set(key, (versions.get(key) || 0) + 1);
  cache.set(key, { data, timestamp: Date.now() });
  notify(key, { data });
  // List responses already contain complete project documents.
  if (path === "/projects" && Array.isArray(data)) for (const project of data) cacheResource(`/projects/${project._id}`, uid, project);
}
export function forgetResource(path, uid) { forget(keyFor(path, uid)); }
export function forgetResourcePrefix(path, uid) {
  const prefix = keyFor(path, uid);
  for (const key of known()) if (key === prefix || key.startsWith(`${prefix}/`)) forget(key);
}
const known = () => new Set([...cache.keys(), ...pending.keys(), ...watchers.keys()]);
/** Drops everything about one project, plus the lists that count it. Quiet leaves its open screens alone while they close. */
export function forgetProject(projectId, uid, { quiet = false } = {}) {
  for (const key of known()) if (key.startsWith(`${uid}:`) && key.includes(projectId)) forget(key, quiet);
  forgetResource("/projects", uid); forgetResource("/insights/overview", uid);
}
export function prefetchResource(path, uid, force = false) {
  if (!uid) return Promise.resolve(null);
  const key = keyFor(path, uid);
  const saved = cache.get(key);
  if (!force && saved && Date.now() - saved.timestamp < lifetime) return Promise.resolve(saved.data);
  if (pending.has(key)) return pending.get(key);
  const version = versions.get(key) || 0;
  const request = apiRequest(path, { uid }).then((data) => {
    if ((versions.get(key) || 0) !== version) return cache.get(key)?.data ?? null;
    cacheResource(path, uid, data);
    return data;
  }, (error) => {
    // Access was taken away or the thing is gone, so the saved copy must not outlive it.
    if ([403, 404].includes(error.status) && (versions.get(key) || 0) === version) cache.delete(key);
    throw error;
  }).finally(() => { if (pending.get(key) === request) pending.delete(key); });
  pending.set(key, request);
  return request;
}
