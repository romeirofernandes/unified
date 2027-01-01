import { useCallback, useEffect, useRef, useState } from "react";
import { useApiResource } from "@/hooks/use-api-resource";
import { apiRequest } from "@/lib/api";
import { forgetResource, forgetResourcePrefix, prefetchResource, readResource } from "@/lib/resource-cache";
import { appendPage, inboxPath, inboxStates, outcomeGroups, placeItems, withOutcome } from "@/lib/inbox";

export function useInbox(projectId, uid, filter) {
  const path = inboxPath(projectId, filter);
  const { data: page, error, setData, refresh } = useApiResource(path, uid);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState("");
  const [counts, setCounts] = useState(null);
  if (page && page.counts !== counts) setCounts(page.counts);
  const active = useRef({ path, filter, setData, refresh });
  const pending = useRef(0);
  const stale = useRef(false);
  const loadingCursor = useRef("");

  useEffect(() => { active.current = { path, filter, setData, refresh }; });
  useEffect(() => { if (pending.current) stale.current = true; setMoreError(""); }, [path]);
  useEffect(() => {
    // Reloading replaces the list with its first page, so leave longer lists alone.
    const onFocus = () => {
      const current = readResource(active.current.path, uid)?.data;
      if (!pending.current && current && current.items.length <= 30) active.current.refresh();
    };
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [uid]);

  const updatePage = useCallback((target, update) => {
    const current = readResource(target, uid)?.data;
    if (!current) return;
    if (active.current.path === target) active.current.setData(update(current));
    else forgetResource(target, uid);
  }, [uid]);

  const prefetchFilter = (state) => {
    if (!pending.current && state !== filter) void prefetchResource(inboxPath(projectId, state), uid).catch(() => {});
  };

  // A dismissed suggestion leaves the answer itself alone.
  const clearProposal = (id) => updatePage(path, (current) => ({ ...current, items: current.items.map((item) => item._id === id ? { ...item, proposal: null } : item) }));

  async function loadMore() {
    const cursor = page?.nextCursor;
    if (!cursor || loadingCursor.current === cursor) return;
    loadingCursor.current = cursor;
    setLoadingMore(true); setMoreError("");
    try {
      const next = await apiRequest(inboxPath(projectId, filter, cursor), { uid });
      updatePage(path, (current) => current.nextCursor !== cursor ? current
        : appendPage(current, pending.current ? { ...next, counts: current.counts } : next));
    } catch (error) { setMoreError(error.message); }
    finally { loadingCursor.current = ""; setLoadingMore(false); }
  }

  // Each change is { item, state, note, owner, ownerId, dueAt }. The list moves first; failed writes move back.
  async function save(changes, { notify = false } = {}) {
    const { path: target, filter: shown } = active.current;
    const optimistic = new Map(changes.map((change) => [change.item._id, { ...withOutcome(change.item, change), unsettled: true }]));
    pending.current += 1;
    updatePage(target, (current) => placeItems(current, shown, [...optimistic.values()], changes.map(({ item }) => item)));
    for (const state of inboxStates) if (inboxPath(projectId, state) !== target) forgetResource(inboxPath(projectId, state), uid);

    const result = { saved: [], failed: [], error: "", notification: "skipped" };
    let latest = null;
    for (const group of outcomeGroups(changes.map(({ item, ...change }) => ({ ...change, id: item._id })))) {
      const { feedbackIds, ...body } = group;
      const members = changes.filter(({ item }) => feedbackIds.includes(item._id));
      // What was on screen. The server refuses if the reporter or a teammate changed it since.
      const seen = Object.fromEntries(members.filter(({ item }) => !item.unsettled).map(({ item }) => [item._id, item.outcome?.decidedAt ?? null]));
      try {
        const response = changes.length === 1
          // Sending waits on the mail server, so give it longer than a normal save.
          ? await apiRequest(`/outcomes/${projectId}/${feedbackIds[0]}`, { uid, method: "PATCH", body: { ...body, notify, ...(feedbackIds[0] in seen && { decidedAt: seen[feedbackIds[0]] }) }, ...(notify ? { signal: AbortSignal.timeout(45000) } : {}) })
          : await apiRequest(`/outcomes/${projectId}`, { uid, method: "PATCH", body: { ...group, seen } });
        const skipped = new Set(response.skipped || []);
        const kept = members.filter(({ item }) => !skipped.has(item._id));
        if (skipped.size) {
          stale.current = true;
          result.error = "They changed while you were looking at them.";
          result.failed.push(...members.filter(({ item }) => skipped.has(item._id)).map(({ item }) => item));
        }
        latest = response.counts;
        if (response.notification) result.notification = response.notification;
        if (response.item) updatePage(target, (current) => ({ ...current, items: current.items.map((item) => item._id === response.item._id ? response.item : item) }));
        const settled = (item) => { const { unsettled: _, ...rest } = optimistic.get(item._id); return { ...rest, outcome: rest.outcome && { ...rest.outcome, decidedAt: response.decidedAt || rest.outcome.decidedAt } }; };
        if (!response.item) updatePage(target, (current) => ({ ...current, items: current.items.map((item) => item.unsettled && kept.some((member) => member.item._id === item._id) ? settled(item) : item) }));
        forgetResource("/insights/overview", uid);
        forgetResourcePrefix(`/insights/${projectId}`, uid);
        result.saved.push(...kept.map(({ item }) => ({ item, current: response.item || settled(item) })));
      } catch (error) {
        result.error = error.message;
        if (error.status === 409) stale.current = true;
        // Without a reply from the server, the email may already be out. Ask what was saved.
        if (notify && !error.status) result.unconfirmed = stale.current = true;
        result.failed.push(...members.map(({ item }) => item));
      }
    }
    if (result.failed.length) updatePage(target, (current) => placeItems(current, shown, result.failed, result.failed.map((item) => optimistic.get(item._id))));

    pending.current -= 1;
    if (!pending.current) {
      const current = active.current;
      if (stale.current || current.path !== target) {
        stale.current = false;
        // A list requested mid-save may predate it. Let that request finish, then ask again.
        void prefetchResource(current.path, uid).catch(() => {}).then(() => active.current.refresh());
      } else if (latest) updatePage(target, (value) => ({ ...value, counts: latest }));
    }
    return result;
  }

  return { page, counts, error, refresh, loadMore, loadingMore, moreError, prefetchFilter, save, clearProposal };
}
