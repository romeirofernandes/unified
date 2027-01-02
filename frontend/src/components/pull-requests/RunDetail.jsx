import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion as Motion, useReducedMotion } from "motion/react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowLeft02Icon, ArrowUpRight01Icon, Delete01Icon } from "@hugeicons/core-free-icons";
import { Tabs, TabsList, TabsTrigger } from "@/components/motion/tabs";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import IconButton from "@/components/shared/IconButton";
import { ErrorMessage, LoadError, LoadingState } from "@/components/shared/PageState";
import { Button } from "@/components/ui/button";
import { Elapsed, PixelLoader } from "@/components/ui/pixel-loader";
import { ShimmeringText } from "@/components/shimmering-text";
import { useApiResource } from "@/hooks/use-api-resource";
import { useRunLive } from "@/hooks/use-run-live";
import { apiRequest } from "@/lib/api";
import { currentStage, pipelineStates } from "@/lib/fix-pipeline";
import { activeStatuses, cancellableStatuses, hasQuestion, labelFor, replacedLabel, watchedStatuses, workingStatuses } from "@/lib/pull-request-status";
import { forgetResourcePrefix } from "@/lib/resource-cache";
import { latestTry, liveLine } from "@/lib/run-story";
import NewFixButton from "./NewFixButton";
import AnswerRun from "./AnswerRun";
import RunActivity from "./RunActivity";
import RunChanges from "./RunChanges";
import RunOverview from "./RunOverview";
import StageTrack from "./StageTrack";

const confirmations = {
  shipped: { title: "Has this fix reached users?", label: "Mark shipped", description: "This moves the issue to Done and emails the people who reported it and asked to hear back, if that’s turned on." },
  cancel: { title: "Cancel this run?", label: "Cancel run", description: "This stops the attempt and moves the issue back to To do. Pull requests already on GitHub stay there." },
  delete: { title: "Delete this run?", label: "Delete run", description: "Its plan, changes and activity go for good. The issue stays on your workbench." },
};
const fallback = {
  eligible: "It looks like a good fit. Nothing changes on GitHub until you start.",
  merged: "Once it’s live for your users, mark it shipped and we’ll tell the people who asked.",
};

function pollEvery(run, live) {
  if (!run || live) return 0;
  if (activeStatuses.includes(run.status) || watchedStatuses.includes(run.status)) return 8000;
  if (run.status !== "shipped") return 0;
  return ["pending", "failed"].includes(run.notification?.status) ? 15000 : run.evidence?.verdicts?.waiting ? 30000 : 0;
}

export default function RunDetail({ runId, projectId, uid, canEdit, replaced = false, refreshList, onBack, onCreate, onDeleted }) {
  const path = `/pull-requests/${projectId}/runs/${runId}`;
  const { data: run, loading, error: loadError, reload, setData } = useApiResource(path, uid);
  const [tab, setTab] = useState("overview");
  // Stages open as the run reaches them and stay open, so nothing folds away while someone reads.
  const [reached, setReached] = useState([]);
  const [toggled, setToggled] = useState({});
  const [confirm, setConfirm] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const guard = useRef(false);
  const reduced = useReducedMotion();
  const status = run?.status;
  const live = useRunLive(path, uid, activeStatuses.includes(status) || watchedStatuses.includes(status), setData);
  const polling = pollEvery(run, live);
  useEffect(() => { if (!polling) return; const timer = setInterval(reload, polling); return () => clearInterval(timer); }, [polling, reload]);
  useEffect(() => { if (status) refreshList(); }, [status, refreshList]);
  const stages = pipelineStates(run);
  const current = currentStage(stages);
  if (run && reached.at(-1) !== current.id) setReached([...reached, current.id]);
  const isOpen = (id) => toggled[id] ?? reached.includes(id);
  function showStage(id) {
    setToggled((value) => ({ ...value, [id]: true })); setTab("activity");
    requestAnimationFrame(() => document.getElementById(`activity-${id}`)?.scrollIntoView({ block: "nearest" }));
  }
  async function act(action, body = {}) {
    if (guard.current) return;
    guard.current = true; setPending(true); setError("");
    try {
      if (action === "delete") {
        await apiRequest(path, { uid, method: "DELETE" });
        onDeleted(runId); return;
      }
      await apiRequest(`${path}/${action}`, { uid, method: "POST", body });
      setConfirm(null); reload(); forgetResourcePrefix(`/workbench/${projectId}`, uid); refreshList();
    } catch (error) { setError(error.message); }
    finally { guard.current = false; setPending(false); }
  }
  const back = <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Back to fixes" onClick={onBack}><HugeiconsIcon icon={ArrowLeft02Icon} size={18} strokeWidth={1.6} aria-hidden="true" /></Button>;
  const create = canEdit && <NewFixButton className="ms-auto hidden lg:inline-flex" onClick={onCreate} />;
  if (loading || loadError) return <><header className="flex min-h-12 shrink-0 items-center border-b border-border px-2">{back}{create}</header><div className="p-5 lg:p-8">{loading ? <LoadingState variant="run" /> : <LoadError onRetry={reload}>{loadError}</LoadError>}</div></>;

  const working = workingStatuses.includes(status);
  const doing = activeStatuses.includes(status) ? liveLine(latestTry(run).run, current) : null;
  const explanation = status === "eligible" ? run.assessment?.reason || fallback.eligible : status === "merged" ? fallback.merged : status === "shipped" && run.notification?.message || run.message || current.detail;
  const files = new Set((run.patch || []).map((edit) => edit.path)).size;
  const label = replaced ? replacedLabel : labelFor(run);
  const open = run.prUrl && !["closed", "shipped", "merged"].includes(status);
  const copy = { ...confirmations[confirm || "delete"] };
  if (confirm === "delete" && open) copy.description += ` Pull request #${run.prNumber} stays open on GitHub, but we’ll stop following it here.`;
  if (confirm === "delete" && status === "merged") copy.description += " You won’t be able to mark it shipped from here.";
  const yourReview = ["checks_passed", "ready_for_review", "needs_attention"].includes(status);

  return <>
    <header className="flex min-h-12 shrink-0 items-center gap-2 border-b border-border px-2 lg:ps-8">
      {back}
      <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{run.repository}{run.prNumber ? `, pull request #${run.prNumber}` : ""}</p>
      {canEdit && cancellableStatuses.includes(status) && <Button variant="ghost" size="compact" disabled={pending} onClick={() => setConfirm("cancel")}>Cancel run</Button>}
      {run.prUrl && !yourReview && <Button asChild variant="ghost" size="compact"><a href={run.prUrl} target="_blank" rel="noreferrer">Open PR #{run.prNumber}</a></Button>}
      {canEdit && !run.active && <IconButton variant="destructive-ghost" icon={Delete01Icon} label="Delete this run" tooltip="Delete run" disabled={pending} onClick={() => setConfirm("delete")} />}
      {create}
    </header>
    <div className="@container min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-gutter:stable]">
      <div className="px-5 py-6 lg:px-8 lg:py-8">
        <p className="line-clamp-2 break-words text-[13px] leading-5 text-muted-foreground">{run.issue.title}</p>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
          <div role="status" className="min-w-0 max-w-xl flex-1 basis-72">
            <AnimatePresence mode="wait" initial={false}>
              <Motion.div key={label} initial={reduced ? false : { opacity: 0, y: 6, filter: "blur(4px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={reduced ? undefined : { opacity: 0, y: -6, filter: "blur(4px)" }} transition={{ duration: 0.18 }}>
                <h2 className={`font-heading text-2xl leading-8 font-semibold tracking-[-0.022em] text-balance ${!replaced && ["failed", "needs_attention"].includes(status) ? "text-destructive" : ""}`}>{label}</h2>
              </Motion.div>
            </AnimatePresence>
            {/* Two lines are always kept, so the steps below stay put as this changes. */}
            <div className="mt-1.5 min-h-12 text-sm leading-6 text-muted-foreground">
              {doing ? <p className="flex min-w-0 items-center gap-2.5"><PixelLoader /><ShimmeringText key={doing.text} text={doing.text} className="min-w-0 truncate leading-6 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300" />{doing.since && <Elapsed since={doing.since} />}</p>
                : <p className="whitespace-pre-wrap break-words text-pretty">{explanation}</p>}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 empty:hidden sm:min-h-10">
            {run.prUrl && yourReview && <Button asChild><a href={run.prUrl} target="_blank" rel="noreferrer"><span className="inline-flex items-center gap-1.5">Open PR #{run.prNumber}<HugeiconsIcon icon={ArrowUpRight01Icon} size={16} strokeWidth={1.8} aria-hidden="true" /></span></a></Button>}
            {canEdit && status === "eligible" && <Button loading={pending} onClick={() => act("attempt")}>Start fix</Button>}
            {canEdit && status === "merged" && <Button disabled={pending} onClick={() => setConfirm("shipped")}>Mark shipped</Button>}
            {canEdit && status === "failed" && !replaced && <Button loading={pending} onClick={() => act(run.branch ? "recover" : "retry")}>{run.branch ? "Finish opening the PR" : "Try again"}</Button>}
          </div>
        </div>
        {canEdit && status === "not_suitable" && <AnswerRun question={hasQuestion(run) ? run.assessment.question : ""} pending={pending} onRetry={(answer) => act("retry", answer ? { answer } : {})} />}
        {error && !confirm && <div className="mt-4"><ErrorMessage>{error}</ErrorMessage></div>}
        <div className="my-8"><StageTrack stages={stages} working={working} onSelect={showStage} /></div>
        <Tabs value={tab} onValueChange={setTab} variant="underline">
          <TabsList aria-label="Fix details" className="flex w-full">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="activity">Activity</TabsTrigger>
            <TabsTrigger value="changes">Changes{files > 0 && <span className="ms-2 text-xs font-normal tabular-nums text-muted-foreground">{files}</span>}</TabsTrigger>
          </TabsList>
        </Tabs>
        <div key={tab} className="pt-6 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200">
          {tab === "overview" ? <RunOverview run={run} /> : tab === "changes" ? <RunChanges run={run} /> : <RunActivity stages={stages} run={run} working={working} isOpen={isOpen} onToggle={(id) => setToggled((value) => ({ ...value, [id]: !isOpen(id) }))} />}
        </div>
      </div>
    </div>
    <ConfirmDialog open={!!confirm} onClose={() => { setConfirm(null); setError(""); }} onConfirm={() => act(confirm)} pending={pending} error={error} title={copy.title} description={copy.description} confirmLabel={copy.label} confirmVariant={confirm === "shipped" ? "primary" : "destructive"} />
  </>;
}
