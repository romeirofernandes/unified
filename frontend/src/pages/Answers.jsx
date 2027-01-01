import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Tabs, TabsList, TabsTrigger } from "@/components/motion/tabs";
import { OutcomeIcon } from "@/components/inbox/OutcomeActions";
import VerdictNote from "@/components/inbox/VerdictNote";
import { controlClass } from "@/components/shared/FormField";
import PageHeader from "@/components/shared/PageHeader";
import { EmptyState, ErrorMessage, LoadError, LoadingState } from "@/components/shared/PageState";
import ProjectPicker from "@/components/shared/ProjectPicker";
import { Button } from "@/components/ui/button";
import { useApiResource } from "@/hooks/use-api-resource";
import { useAuth } from "@/hooks/use-auth";
import { apiRequest } from "@/lib/api";
import { dayFormat, daysUntil, dueText } from "@/lib/duration";
import { inboxResponse, outcomeLabels, stateOf } from "@/lib/inbox";

const views = { all: "All", planned: "Planned", fixed: "Fixed", declined: "Declined", overdue: "Overdue", confirmed: "Confirmed" };
const filters = ["overdue", "confirmed"];
const date = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" });

function Answer({ item, fields, projectId }) {
  const { primary } = inboxResponse(item, fields);
  const state = stateOf(item);
  const late = state === "planned" && item.dueAt && daysUntil(item.dueAt) < 0;
  return <li className="relative grid gap-x-8 gap-y-3 px-5 py-5 transition-colors hover:bg-hover md:grid-cols-2">
    <p className="min-w-0 break-words text-sm leading-6">
      <Link to={`/dashboard/inbox?project=${projectId}&state=${state}&response=${item._id}`} className="line-clamp-3 outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring">{primary?.value || "No written answer"}</Link>
    </p>
    <div className="min-w-0 space-y-1.5">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm"><OutcomeIcon state={state} /><span className="font-medium">{outcomeLabels[state]}</span><span className="text-[13px] text-muted-foreground">{date.format(new Date(item.outcome.decidedAt))}{item.outcome.owner ? ` by ${item.outcome.owner}` : ""}</span></p>
      {item.outcome.note && <p className="line-clamp-3 break-words text-sm leading-6 text-muted-foreground">{item.outcome.note}</p>}
      {state === "planned" && item.dueAt && <p className={`text-[13px] leading-5 ${late ? "text-destructive" : "text-muted-foreground"}`}>{late ? `${dueText(item.dueAt)}, promised for ${dayFormat.format(new Date(item.dueAt))}` : `Promised for ${dayFormat.format(new Date(item.dueAt))}`}</p>}
      <VerdictNote item={item} />
    </div>
  </li>;
}

const empty = {
  all: ["No answers yet", "Answer something in the inbox and it will be kept here, ready for the next person who asks."],
  overdue: ["Nothing is overdue", "Every promise you gave a date is still on time."],
  confirmed: ["No confirmed fixes yet", "When a reporter says a fix worked, it shows up here."],
};

function ProjectAnswers({ project, uid, params, setParams }) {
  const view = views[params.get("filter")] && filters.includes(params.get("filter")) ? params.get("filter") : views[params.get("state")] ? params.get("state") : "all";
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
      setData((previous) => ({ ...next, items: [...previous.items, ...next.items] }));
      setMore({ pending: false, error: "" });
    } catch (error) { setMore({ pending: false, error: error.message }); }
  }
  const [title, description] = search ? ["No matching answers", "Try a different word from the feedback or the note."] : empty[view] || [`Nothing ${view} yet`, "Answers you give in the inbox are kept here."];
  return <>
    <Tabs value={view} onValueChange={(next) => update(filters.includes(next) ? { filter: next, state: "" } : { state: next === "all" ? "" : next, filter: "" })} variant="underline">
      <TabsList aria-label="Filter answers" className="flex w-full">{Object.entries(views).map(([value, label]) => <TabsTrigger key={value} value={value}>{label}</TabsTrigger>)}</TabsList>
    </Tabs>
    <input type="search" aria-label="Search answers" maxLength={120} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search feedback and notes…" className={`${controlClass} sm:max-w-md [&::-webkit-search-cancel-button]:appearance-none`} />
    {error && !data ? <LoadError onRetry={reload}>{error}</LoadError>
      : !data ? <LoadingState variant="answers" />
        : !data.items.length ? <EmptyState title={title} description={description} />
          : <ul aria-label="Answers" className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">{data.items.map((item) => <Answer key={item._id} item={item} fields={project.fields || []} projectId={project._id} />)}</ul>}
    <ErrorMessage>{more.error}</ErrorMessage>
    {data?.nextCursor && <Button variant="secondary" className="self-center" loading={more.pending} onClick={loadMore}>Load more</Button>}
  </>;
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
