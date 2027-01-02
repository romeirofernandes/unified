import { useEffect, useId, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import { AlertCircleIcon, Calendar03Icon, CancelCircleIcon, CheckListIcon, CheckmarkBadge01Icon, CheckmarkCircle02Icon, Clock01Icon, Search01Icon } from "@hugeicons/core-free-icons";
import { Tabs, TabsList, TabsTrigger } from "@/components/motion/tabs";
import { OutcomeIcon } from "@/components/inbox/OutcomeActions";
import VerdictNote from "@/components/inbox/VerdictNote";
import PageHeader from "@/components/shared/PageHeader";
import { EmptyState, ErrorMessage, LoadError, LoadingState } from "@/components/shared/PageState";
import { AnswerRowsLoading } from "@/components/shared/loading/AnswersLoading";
import ProjectPicker from "@/components/shared/ProjectPicker";
import { Button } from "@/components/ui/button";
import { Skeleton } from "skullet/react";
import { useApiResource } from "@/hooks/use-api-resource";
import { useAuth } from "@/hooks/use-auth";
import { apiRequest } from "@/lib/api";
import { dayFormat, daysUntil, dueText, hoursText } from "@/lib/duration";
import { inboxResponse, outcomeLabels, stateOf } from "@/lib/inbox";

const views = {
  all: { label: "All answers", short: "All", icon: CheckListIcon }, planned: { label: "Planned", icon: Calendar03Icon }, fixed: { label: "Fixed", icon: CheckmarkCircle02Icon }, declined: { label: "Declined", icon: CancelCircleIcon },
  overdue: { label: "Overdue", icon: AlertCircleIcon }, awaiting: { label: "Waiting to hear back", short: "Waiting", icon: Clock01Icon }, confirmed: { label: "Confirmed by them", short: "Confirmed", icon: CheckmarkBadge01Icon },
};
const filters = ["overdue", "awaiting", "confirmed"];
const groups = [["What you said", ["all", "planned", "fixed", "declined"]], ["Did it hold up", filters]];
const date = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
const month = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" });

function byMonth(items) {
  const months = [];
  for (const item of items) {
    const label = month.format(new Date(item.outcome.decidedAt));
    if (months.at(-1)?.label !== label) months.push({ label, items: [] });
    months.at(-1).items.push(item);
  }
  return months;
}

/** What someone said on the left, what they were told on the right. */
function Answer({ item, fields, projectId }) {
  const { primary } = inboxResponse(item, fields);
  const state = stateOf(item);
  const { note, owner, decidedAt } = item.outcome;
  const late = state === "planned" && item.dueAt && daysUntil(item.dueAt) < 0;
  return <li className="relative grid gap-x-10 gap-y-3 px-5 py-4 transition-colors hover:bg-hover lg:px-8 @2xl:grid-cols-2">
    <Link to={`/dashboard/inbox?project=${projectId}&state=${state}&response=${item._id}`} className="line-clamp-3 min-w-0 break-words text-sm leading-6 text-pretty outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring">{primary?.value || "No written answer"}</Link>
    <div className="flex min-w-0 gap-2.5">
      <span className="mt-1"><OutcomeIcon state={state} /></span>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="line-clamp-3 break-words text-sm leading-6 text-pretty">{note ? <><span className="sr-only">{outcomeLabels[state]}: </span>{note}</> : outcomeLabels[state]}</p>
        <p className="text-xs leading-5 text-muted-foreground">{note && `${outcomeLabels[state]}, `}{date.format(new Date(decidedAt))}{owner ? ` by ${owner}` : ""}{state === "planned" && item.dueAt && <span className={late ? "text-destructive" : ""}>. {late ? `${dueText(item.dueAt)}, promised for` : "Promised for"} {dayFormat.format(new Date(item.dueAt))}</span>}</p>
        <VerdictNote item={item} />
      </div>
    </div>
  </li>;
}

function Views({ view, counts, onView }) {
  const id = useId();
  return <nav aria-label="Filter answers" className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-3">{groups.map(([label, items], index) => <section key={label} aria-labelledby={`${id}-${index}`}>
    <h2 id={`${id}-${index}`} className="px-5 pt-4 pb-1.5 text-xs font-normal text-muted-foreground">{label}</h2>
    <ul>{items.map((key) => {
      const selected = key === view;
      const alert = key === "overdue" && counts?.overdue > 0;
      return <li key={key}><button type="button" aria-current={selected ? "true" : undefined} onClick={() => onView(key)} className={`flex h-10 w-full items-center gap-3 px-5 text-start text-[13px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${selected ? "bg-active shadow-[inset_2px_0_0_var(--ring)]" : "hover:bg-hover"}`}>
        <HugeiconsIcon icon={views[key].icon} size={16} strokeWidth={1.6} aria-hidden="true" className={`shrink-0 ${alert ? "text-destructive" : selected ? "text-fluid-accent" : "text-muted-foreground"}`} />
        <span className="min-w-0 flex-1 truncate">{views[key].label}</span>
        <span className={`min-w-6 text-end text-xs tabular-nums ${alert ? "text-destructive" : "text-muted-foreground"}`}>{counts?.[key]}</span>
      </button></li>;
    })}</ul>
  </section>)}</nav>;
}

/** How the answering is going, in the two numbers that matter. */
function Record({ projectId, uid }) {
  const { data } = useApiResource(`/insights/${projectId}/health`, uid);
  const heard = (data?.confirmed || 0) + (data?.denied || 0);
  const rows = [data?.medianAnswerHours != null && ["Usual wait for an answer", hoursText(data.medianAnswerHours)], heard > 0 && ["Fixes that worked", `${data.confirmed} of ${heard}`]].filter(Boolean);
  if (!rows.length) return null;
  return <dl className="shrink-0 space-y-3 border-t border-border px-5 py-4">{rows.map(([label, value]) => <div key={label} className="flex items-baseline justify-between gap-3"><dt className="text-xs leading-4 text-muted-foreground">{label}</dt><dd className="shrink-0 text-[13px] leading-5 font-medium tabular-nums">{value}</dd></div>)}</dl>;
}

const empty = {
  all: ["No answers yet", "Answer something in the inbox and it will be kept here, ready for the next person who asks."],
  overdue: ["Nothing is overdue", "Every promise you gave a date is still on time."],
  awaiting: ["Nobody left to hear from", "Once a reply goes out, it waits here until they say whether the fix worked."],
  confirmed: ["No confirmed fixes yet", "When a reporter says a fix worked, it shows up here."],
};

function ProjectAnswers({ project, uid, params, setParams }) {
  const view = filters.includes(params.get("filter")) ? params.get("filter") : views[params.get("state")] ? params.get("state") : "all";
  const search = params.get("q") || "";
  const [query, setQuery] = useState(search);
  const filterParams = new URLSearchParams({ ...(filters.includes(view) ? { filter: view } : { state: view }), ...(search ? { q: search } : {}) });
  const path = `/insights/${project._id}/answers?${filterParams}`;
  const { data, error, reload, setData } = useApiResource(path, uid);
  const [more, setMore] = useState({ pending: false, error: "" });
  const update = (changes) => setParams((previous) => {
    const next = new URLSearchParams(previous);
    next.set("project", project._id);
    for (const [key, value] of Object.entries(changes)) if (value) next.set(key, value); else next.delete(key);
    return next;
  }, { replace: true });

  useEffect(() => {
    if (query.trim() === search) return;
    const timer = setTimeout(() => update({ q: query.trim() }), 300);
    return () => clearTimeout(timer);
  });

  async function loadMore() {
    setMore({ pending: true, error: "" });
    try {
      const next = await apiRequest(`${path}&cursor=${encodeURIComponent(data.nextCursor)}`, { uid });
      setData((previous) => ({ ...previous, ...next, items: [...previous.items, ...next.items] }));
      setMore({ pending: false, error: "" });
    } catch (error) { setMore({ pending: false, error: error.message }); }
  }
  const [title, description] = search ? ["No matching answers", "Try a different word from the feedback or the note."] : empty[view] || [`Nothing ${view} yet`, "Answers you give in the inbox are kept here."];
  const onView = (next) => { setMore({ pending: false, error: "" }); update(filters.includes(next) ? { filter: next, state: "" } : { state: next === "all" ? "" : next, filter: "" }); };
  // Keep the last known numbers while another view loads, so the list beside them doesn’t blink.
  const [counts, setCounts] = useState(data?.counts);
  if (data?.counts && data.counts !== counts) setCounts(data.counts);
  return <div className="flex min-h-0 flex-1 overflow-hidden rounded-xl border border-border bg-card">
    <div className="hidden w-[260px] shrink-0 flex-col border-e border-border lg:flex"><Views view={view} counts={counts} onView={onView} /><Record projectId={project._id} uid={uid} /></div>
    <div className="flex min-w-0 flex-1 flex-col">
      <label className="flex min-h-12 shrink-0 cursor-text items-center gap-3 border-b border-border px-5 lg:px-8">
        <HugeiconsIcon icon={Search01Icon} size={16} strokeWidth={1.7} aria-hidden="true" className="shrink-0 text-muted-foreground" />
        <input type="search" aria-label="Search answers" maxLength={120} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search feedback and notes" className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground sm:text-sm [&::-webkit-search-cancel-button]:appearance-none" />
        {query && <Button variant="ghost" size="compact" onClick={() => { setQuery(""); update({ q: "" }); }}>Clear</Button>}
      </label>
      <Tabs value={view} onValueChange={onView} variant="underline" className="shrink-0 lg:hidden">
        <TabsList aria-label="Filter answers" className="flex w-full px-2">{Object.entries(views).map(([value, { label, short = label }]) => <TabsTrigger key={value} value={value}>{short}</TabsTrigger>)}</TabsList>
      </Tabs>
      <div key={view} className="@container flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200">
        {error && !data ? <div className="p-5 lg:p-8"><LoadError onRetry={reload}>{error}</LoadError></div>
          : !data ? <Skeleton loading id="answer-rows" label="Loading answers"><AnswerRowsLoading /></Skeleton>
            : !data.items.length ? <div className="flex flex-1 items-center justify-center"><EmptyState title={title} description={description} /></div>
              : byMonth(data.items).map((group) => <section key={group.label} aria-label={group.label}>
                <h2 className="sticky top-0 z-10 border-b border-border bg-card px-5 py-2.5 text-xs leading-4 font-normal text-muted-foreground lg:px-8">{group.label}</h2>
                <ul className="divide-y divide-border border-b border-border">{group.items.map((item) => <Answer key={item._id} item={item} fields={project.fields || []} projectId={project._id} />)}</ul>
              </section>)}
        {(more.error || data?.nextCursor) && <div className="flex flex-col items-center gap-3 p-5"><ErrorMessage>{more.error}</ErrorMessage>{data?.nextCursor && <Button variant="secondary" loading={more.pending} onClick={loadMore}>Load more</Button>}</div>}
      </div>
    </div>
  </div>;
}

export default function Answers() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useApiResource("/projects", user?.uid);
  const [params, setParams] = useSearchParams();
  const projects = data || [];
  const project = projects.find((item) => item._id === params.get("project")) || projects[0];
  return <>
    <PageHeader title="Answers" description="Everything you’ve told people, and whether it held up." action={project && <ProjectPicker projects={projects} value={project._id} triggerClassName="bg-card hover:bg-card" onChange={(value) => setParams({ project: value })} />} />
    {loading ? <LoadingState variant="answers" /> : error && !data ? <LoadError onRetry={reload}>{error}</LoadError>
      : !project ? <EmptyState title="Create a project first" description="Answers you give to its feedback will be kept here." />
        : <ProjectAnswers key={project._id} project={project} uid={user?.uid} params={params} setParams={setParams} />}
  </>;
}
