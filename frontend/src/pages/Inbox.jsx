import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Skeleton } from "skullet/react";
import InboxDetail from "@/components/inbox/InboxDetail";
import InboxEmpty from "@/components/inbox/InboxEmpty";
import InboxList from "@/components/inbox/InboxList";
import { InboxRowsLoading } from "@/components/inbox/InboxLoading";
import OutcomeActions from "@/components/inbox/OutcomeActions";
import { useInbox } from "@/components/inbox/use-inbox";
import { Tabs, TabsList, TabsTrigger } from "@/components/motion/tabs";
import PageHeader from "@/components/shared/PageHeader";
import { EmptyState, LoadingState, LoadError } from "@/components/shared/PageState";
import ProjectPicker from "@/components/shared/ProjectPicker";
import { Button } from "@/components/ui/button";
import { useApiResource } from "@/hooks/use-api-resource";
import { useAuth } from "@/hooks/use-auth";
import { apiRequest } from "@/lib/api";
import { inboxShortcut, inboxStates, nextSelection, outcomeLabels, outcomeNotice, savedOutcome, stateOf } from "@/lib/inbox";

function ProjectInbox({ project, uid, params, setParams }) {
  const filter = inboxStates.includes(params.get("state")) ? params.get("state") : "open";
  const inbox = useInbox(project._id, uid, filter);
  const { page, counts } = inbox;
  const canEdit = project.role !== "viewer";
  const fields = project.fields || [];
  const items = page?.items || [];
  const explicit = items.some((item) => item._id === params.get("response"));
  // A linked response that isn’t loaded must never be swapped for another one.
  const absent = !explicit && !!params.get("response");
  const selected = absent ? undefined : explicit ? items.find((item) => item._id === params.get("response")) : items[0];
  const index = items.indexOf(selected);
  const [marked, setMarked] = useState(() => new Set());
  const checked = new Set(items.filter((item) => marked.has(item._id)).map((item) => item._id));
  const [drafts, setDrafts] = useState({});
  const notice = useRef(null);
  const detail = useRef(null);
  const handleKey = useRef(null);
  const moving = useRef(null);
  const clearNotice = () => { if (notice.current !== null) toast.dismiss(notice.current); notice.current = null; };
  // Only the latest change can be undone, so a new notice replaces the last one.
  const announce = (message, action) => { clearNotice(); notice.current = toast.success(message, action && { action, duration: 8000 }); };
  const warn = (message) => { clearNotice(); notice.current = toast.error(message, { duration: 8000 }); };
  // Undo only works while this inbox is on screen.
  useEffect(() => clearNotice, []);

  const go = (changes, replace = true) => setParams((previous) => {
    const next = new URLSearchParams(previous);
    next.set("project", project._id);
    for (const [key, value] of Object.entries(changes)) if (value) next.set(key, value); else next.delete(key);
    return next;
  }, { replace });
  const select = (id, replace) => { moving.current = id || null; go({ response: id }, replace); };
  const showFilter = (state) => { setMarked(new Set()); go({ state: state === "open" ? "" : state, response: "" }, false); };
  const move = (step) => { const next = items[index + step]; if (next) select(next._id); };

  const form = selected && { ...savedOutcome(selected), send: false, ...drafts[selected._id] };
  const edit = (change) => setDrafts((previous) => ({ ...previous, [selected._id]: { note: form.note, owner: form.owner, ownerId: form.ownerId, dueAt: form.dueAt, send: form.send, ...change } }));
  // Typing that happened while a save was running is newer than what was saved, so it stays.
  const dropDrafts = (ids, sent) => setDrafts((previous) => Object.fromEntries(Object.entries(previous).filter(([id, draft]) => !ids.includes(id) || draft !== sent[id])));

  async function save(changes, { notify = false } = {}) {
    const { state } = changes[0];
    const ids = changes.map(({ item }) => item._id);
    const kept = Object.fromEntries(ids.filter((id) => drafts[id]).map((id) => [id, drafts[id]]));
    if (state !== filter && (explicit || !checked.size)) select(nextSelection(items, selected._id, ids));
    setMarked(new Set());
    const request = inbox.save(changes, { notify });
    const undo = async () => {
      const { saved } = await request;
      if (!saved.length) return;
      setDrafts((previous) => ({ ...kept, ...previous }));
      if (state !== filter) go({ state: filter === "open" ? "" : filter, response: saved[0].item._id });
      const { error } = await inbox.save(saved.map(({ item, current }) => ({ item: current, ...savedOutcome(item) })));
      if (error) warn(`Couldn’t undo that. ${error}`);
    };
    // An email can’t be recalled, so wait for the result and never offer Undo beside it.
    if (!notify) announce(outcomeNotice(state, ids.length), { label: "Undo", onClick: undo });
    const { saved, failed, error, notification, unconfirmed } = await request;
    dropDrafts(saved.map(({ item }) => item._id), kept);
    if (unconfirmed) warn("Couldn’t confirm that reply was sent. Check the response before trying again.");
    else if (failed.length) warn(`Couldn’t save ${failed.length === 1 ? "that response" : `${failed.length} responses`}. ${error}`);
    else if (notify) announce(outcomeNotice(state, 1, { emailed: true, notification }));
  }
  async function dismissProposal(item) {
    try { await apiRequest(`/tokens/${project._id}/proposals/${item._id}`, { uid, method: "DELETE" }); inbox.clearProposal(item._id); }
    catch (error) { warn(`Couldn’t dismiss that. ${error.message}`); }
  }

  function choose(state) {
    if (checked.size) {
      const changes = items.filter((item) => checked.has(item._id) && stateOf(item) !== state).map((item) => {
        const { note, owner, ownerId, dueAt } = { ...savedOutcome(item), ...(state !== "open" && drafts[item._id]) };
        return { item, state, note: note.trim(), owner, ownerId, dueAt };
      });
      if (changes.length) void save(changes);
      return;
    }
    if (!selected) return;
    const saved = savedOutcome(selected);
    const notify = state === "fixed" && form.send && selected.canReply && !selected.outcome?.notifiedAt;
    const edited = form.note.trim() !== saved.note || form.owner !== saved.owner || form.ownerId !== saved.ownerId || form.dueAt !== saved.dueAt;
    if (state === saved.state && !notify && (state === "open" || !edited)) return;
    void save([{ item: selected, state, ...(state === "open" ? {} : { note: form.note.trim(), owner: form.owner, ownerId: form.ownerId, ...(state === "planned" ? { dueAt: form.dueAt } : {}) }) }], { notify });
  }

  useEffect(() => {
    handleKey.current = (event) => {
      const action = inboxShortcut(event);
      if (!action || !selected || (action.state && !canEdit)) return;
      // On small screens the list can be showing without its response. Don’t answer something unseen.
      if (action.state && !checked.size && !detail.current?.getClientRects().length) return;
      event.preventDefault();
      // The next response may not be on screen yet. Never answer the one being left.
      if (moving.current && moving.current !== selected._id && items.some((item) => item._id === moving.current)) return;
      if (action.move) move(action.move); else choose(action.state);
    };
  });
  useEffect(() => {
    const listener = (event) => handleKey.current?.(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  const wantsMore = !!page?.nextCursor && !inbox.loadingMore && !inbox.moreError && (items.length < 8 || index >= items.length - 3 || absent);
  const loadMore = useRef(inbox.loadMore);
  useEffect(() => { loadMore.current = inbox.loadMore; });
  useEffect(() => { if (wantsMore) void loadMore.current(); }, [wantsMore]);

  const waiting = !page || (!items.length && !!page.nextCursor && !inbox.moreError);
  if (!counts && !inbox.error) return <LoadingState variant="inbox" />;
  const empty = page && !items.length && !page.nextCursor;
  const failed = inbox.error && !page;
  return <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-card lg:flex-row">
    <section aria-label="Response list" className={`min-h-0 min-w-0 flex-col lg:flex lg:w-[340px] lg:flex-none lg:border-e lg:border-border ${empty || failed ? "flex-none" : "flex-1"} ${explicit && !checked.size ? "hidden" : "flex"}`}>
      <Tabs value={filter} onValueChange={showFilter} variant="underline" className="shrink-0">
        <TabsList aria-label="Filter responses" className="flex h-12 w-full items-end px-2">
          {inboxStates.map((state) => <TabsTrigger key={state} value={state} className="flex-1 justify-center px-2 text-[13px]" onMouseEnter={() => inbox.prefetchFilter(state)} onFocus={() => inbox.prefetchFilter(state)}>
            {outcomeLabels[state]}{counts && <span className="ms-1.5 text-xs font-normal tabular-nums text-muted-foreground">{counts[state] > 999 ? "999+" : counts[state]}</span>}
          </TabsTrigger>)}
        </TabsList>
      </Tabs>
      {failed || empty ? null : waiting ? <div className="animate-in fade-in delay-200 fill-mode-backwards"><Skeleton loading id="inbox-responses" label="Loading responses"><InboxRowsLoading /></Skeleton></div>
        : <InboxList items={items} fields={fields} filter={filter} selectedId={selected?._id} explicit={explicit} canEdit={canEdit} checked={checked}
          onSelect={(id) => select(id, explicit)}
          onCheck={(id, value) => setMarked((previous) => { const next = new Set(previous); if (value) next.add(id); else next.delete(id); return next; })}
          more={{ available: !!page.nextCursor, loading: inbox.loadingMore, error: inbox.moreError, load: inbox.loadMore }} />}
    </section>
    {failed ? <div className="flex flex-1 items-center justify-center p-5"><LoadError onRetry={inbox.refresh}>{inbox.error}</LoadError></div>
      : empty ? <InboxEmpty filter={filter} counts={counts} onFilter={showFilter} />
        : waiting ? null
          : checked.size > 0 ? <section aria-label="Selected responses" className="flex shrink-0 flex-col items-center justify-center gap-5 border-t border-border p-5 text-center lg:min-w-0 lg:flex-1 lg:shrink lg:border-t-0">
            <div className="space-y-1.5"><h2 aria-live="polite" className="font-heading text-base font-semibold tracking-[-0.022em] tabular-nums lg:text-2xl">{checked.size} {checked.size === 1 ? "response" : "responses"} selected</h2>
              <p className="hidden text-sm text-muted-foreground lg:block">One answer goes to all of them. No emails are sent.</p></div>
            <OutcomeActions current={filter} onChoose={choose} />
            <div className="flex gap-1">{checked.size < items.length && <Button variant="ghost" onClick={() => setMarked(new Set(items.map((item) => item._id)))}>Select all {items.length}</Button>}<Button variant="ghost" onClick={() => setMarked(new Set())}>Clear selection</Button></div>
          </section> : absent ? <section aria-label="Selected response" className="hidden min-w-0 flex-1 flex-col items-center justify-center gap-3 p-5 text-center animate-in fade-in delay-300 fill-mode-backwards lg:flex">
            {page.nextCursor && !inbox.moreError ? <p role="status" className="text-sm text-muted-foreground">Finding that response…</p> : <><p className="text-sm text-muted-foreground">That response isn’t in {outcomeLabels[filter]} anymore.</p><Button variant="secondary" onClick={() => select("")}>Show the first one</Button></>}
          </section> : selected && <section ref={detail} aria-label="Selected response" className={`min-h-0 min-w-0 flex-1 flex-col lg:flex ${explicit ? "flex" : "hidden"}`}>
            <InboxDetail key={selected._id} uid={uid} canEdit={canEdit} onDismiss={() => dismissProposal(selected)} item={selected} fields={fields} projectId={project._id} form={form} onEdit={edit} onChoose={choose} onSave={() => choose(stateOf(selected))}
              onBack={() => select("")} onMove={move} position={{ index, total: counts?.[filter] ?? items.length }} last={index === items.length - 1} />
          </section>}
  </div>;
}

export default function Inbox() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useApiResource("/projects", user?.uid);
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const projects = data || [];
  const project = projects.find((item) => item._id === params.get("project")) || projects[0];
  return <>
    <PageHeader title="Inbox" description="Every response gets an answer." action={project && <ProjectPicker projects={projects} value={project._id} triggerClassName="bg-card hover:bg-card" onChange={(value) => setParams({ project: value })} />} />
    {loading ? <LoadingState variant="inbox" /> : error && !data ? <LoadError onRetry={reload}>{error}</LoadError>
      : !project ? <EmptyState drawing={{ figure: "mailbox", name: "unified", message: "Hello", note: "Your first response" }} title="Start with a project" description="Create a form, add it to your app, and its feedback arrives here ready for an answer." action="Create a project" onAction={() => navigate("/dashboard?new=1")} />
        : <ProjectInbox key={`${user?.uid}:${project._id}`} project={project} uid={user?.uid} params={params} setParams={setParams} />}
  </>;
}
