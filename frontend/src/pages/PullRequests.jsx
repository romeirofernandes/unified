import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import RepositoryConnection from "@/components/pull-requests/RepositoryConnection";
import ExecutionTrace from "@/components/pull-requests/ExecutionTrace";
import FilePill from "@/components/pull-requests/FilePill";
import FixPipeline from "@/components/pull-requests/FixPipeline";
import RunEvidence from "@/components/pull-requests/RunEvidence";
import RepairAttempts from "@/components/pull-requests/RepairAttempts";
import PageHeader from "@/components/shared/PageHeader";
import WorkbenchTabs from "@/components/shared/WorkbenchTabs";
import ProjectPicker from "@/components/shared/ProjectPicker";
import FormField from "@/components/shared/FormField";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import { ErrorMessage, LoadingState, EmptyState, LoadError } from "@/components/shared/PageState";
import { Button } from "@/components/ui/button";
import { Select, SelectTrigger, SelectContent, SelectItem } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useAuth } from "@/hooks/use-auth";
import { useRunLive } from "@/hooks/use-run-live";
import { useApiResource } from "@/hooks/use-api-resource";
import { apiRequest } from "@/lib/api";
import { forgetResourcePrefix } from "@/lib/resource-cache";
import { runLabels, activeStatuses, watchedStatuses } from "@/lib/pull-request-status";
import { pipelineStates, stageEvents } from "@/lib/fix-pipeline";

function EmptyPipeline() {
  const [selected, setSelected] = useState(null);
  const stage = pipelineStates(null).find(item => item.id === selected);
  return <section className="overflow-hidden rounded-xl border border-border bg-card"><h2 className="border-b border-border p-5 text-base font-semibold sm:px-6">Fix pipeline</h2><FixPipeline run={null} selectedStage={selected} onSelect={setSelected} /><Dialog open={!!stage} onOpenChange={open => { if (!open) setSelected(null); }}><DialogContent className="border border-border bg-card text-foreground"><DialogHeader><DialogTitle>{stage?.label}</DialogTitle><DialogDescription>{stage?.description}</DialogDescription></DialogHeader></DialogContent></Dialog></section>;
}
function StageDetail({ stage, run }) {
  return <div className="space-y-7 text-sm leading-7">
    <p className="whitespace-pre-wrap break-words">{stage.detail}</p>
    {stage.id === "scope" && <>
      {run.assessment?.plan?.length > 0 && <div className="rounded-xl border border-border bg-background p-4 sm:p-5"><h3 className="mb-3 text-xs font-semibold text-muted-foreground">Proposed change</h3><ol className="list-decimal space-y-3 ps-4">{run.assessment.plan.map((step, index) => <li key={index} className="ps-1">{step}</li>)}</ol></div>}
      <div><h3 className="mb-1 font-semibold">Expected result</h3><p className="whitespace-pre-wrap break-words text-muted-foreground">{run.acceptance}</p></div>
      {run.files?.length > 0 && <div className="space-y-3"><h3 className="text-sm font-semibold">Source files</h3><ul className="space-y-3">{run.files.map(file => <li key={file.path} className="space-y-1.5"><FilePill path={file.path} /><span className="block ps-1 font-mono text-[11px] text-muted-foreground">{file.sha?.slice(0, 12)} · {file.size?.toLocaleString()} bytes</span></li>)}</ul><p className="break-all pt-1 font-mono text-[11px] text-muted-foreground">{run.baseBranch} · {run.baseSha?.slice(0, 12)}</p></div>}

    </>}

    {["pr", "review"].includes(stage.id) && run.prUrl && <Button asChild variant="secondary"><a href={run.prUrl} target="_blank" rel="noreferrer">Open pull request #{run.prNumber}</a></Button>}
    {stage.id === "review" && run.checks?.length > 0 && <ul className="divide-y divide-border">{run.checks.map((check, index) => <li key={index} className="flex flex-wrap justify-between gap-2 py-2"><span>{check.name}</span><span className="text-muted-foreground">{check.conclusion || check.status}</span></li>)}</ul>}
    {stage.id === "notify" && run.notification?.total > 0 && <dl className="grid grid-cols-3 gap-4"><div><dt className="text-xs text-muted-foreground">Opted in</dt><dd className="text-xl font-semibold tabular-nums">{run.notification.total}</dd></div><div><dt className="text-xs text-muted-foreground">Sent</dt><dd className="text-xl font-semibold tabular-nums">{run.notification.sent}</dd></div><div><dt className="text-xs text-muted-foreground">Pending</dt><dd className="text-xl font-semibold tabular-nums">{run.notification.pending}</dd></div></dl>}
  </div>;
}
function RunDetail({ runId, projectId, uid, canEdit, refreshList }) {
  const path = `/pull-requests/${projectId}/runs/${runId}`;
  const { data: run, loading, error: loadError, reload, setData } = useApiResource(path, uid);
  const [selected, setSelected] = useState(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const guard = useRef(false);
  const status = run?.status;
  const live = useRunLive(path, uid, activeStatuses.includes(status) || watchedStatuses.includes(status), setData);
  const polling = live ? 0 : activeStatuses.includes(status) ? 8000 : watchedStatuses.includes(status) ? 8000 : status === "shipped" && ["pending", "failed"].includes(run.notification?.status) ? 15000 : status === "shipped" && run.evidence?.verdicts?.waiting ? 30000 : 0;
  useEffect(() => { if (!polling) return; const timer = setInterval(reload, polling); return () => clearInterval(timer); }, [polling, reload]);
  useEffect(() => { if (status) refreshList(); }, [status, refreshList]);
  async function act(action) {
    if (guard.current) return;
    guard.current = true; setPending(true); setError("");
    try {
      await apiRequest(`${path}/${action}`, { uid, method: "POST", body: {} });
      setConfirm(null); reload(); forgetResourcePrefix(`/workbench/${projectId}`, uid); refreshList();
    } catch (error) { setError(error.message); }
    finally { guard.current = false; setPending(false); }
  }
  if (loading) return <LoadingState variant="run" />;
  if (loadError) return <LoadError onRetry={reload}>{loadError}</LoadError>;
  const stages = pipelineStates(run);
  const current = stages.find(stage => stage.state === "failed") || stages.find(stage => stage.state === "active") || stages[0];
  const stage = stages.find(item => item.id === selected) || current;
  return <section aria-label="Selected run" className="min-w-0 overflow-hidden rounded-xl border border-border bg-card">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-5 sm:px-6"><div className="min-w-0"><h2 className="break-words text-base font-semibold">{run.issue.title}</h2><p role="status" className="mt-1 text-xs text-muted-foreground">{runLabels[status] || status}</p></div><div className="flex gap-2">{run.prUrl && <Button asChild variant="secondary"><a href={run.prUrl} target="_blank" rel="noreferrer">PR #{run.prNumber}</a></Button>}</div></header>
    <FixPipeline run={run} selectedStage={stage.id} onSelect={id => { setSelected(id); setDetailOpen(true); }} />
    <RunEvidence evidence={run.evidence} />
    <RepairAttempts repairs={run.repairs} repository={run.repository} />
    {activeStatuses.includes(status) && !detailOpen && <div className="border-t border-border bg-card p-5 sm:p-6"><ExecutionTrace key={current.id} embedded defaultExpanded={false} events={stageEvents(run, current.id)} state={current.state} run={run} stageId={current.id} live={live} /></div>}
    {current.state === "failed" && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-card p-4 sm:px-6"><p className="min-w-0 flex-1 text-sm text-destructive">{current.label} needs attention.</p><Button variant="secondary" onClick={() => { setSelected(current.id); setDetailOpen(true); }}>View details</Button></div>}
    {canEdit && (["queued", "assessing", "eligible", "queued_fix", "generating", "merged"].includes(status) || (status === "failed" && run.branch)) ? <footer className="flex flex-wrap items-center justify-end gap-3 border-t border-border bg-card p-4 sm:px-6">
      {["queued", "assessing", "eligible", "queued_fix", "generating"].includes(status) && <Button variant="destructive" disabled={pending} onClick={() => setConfirm("cancel")}>Cancel run</Button>}
      {status === "failed" && run.branch && <Button variant="secondary" loading={pending} onClick={() => act("recover")}>Recover publication</Button>}
      {status === "eligible" && <Button loading={pending} onClick={() => act("attempt")}>Start fix</Button>}
      {status === "merged" && <Button loading={pending} onClick={() => setConfirm("shipped")}>Mark shipped</Button>}
    </footer> : null}
    {error && <div className="px-5 pb-4"><ErrorMessage>{error}</ErrorMessage></div>}
    <Dialog open={detailOpen} onOpenChange={setDetailOpen}><DialogContent size="lg" className="max-h-[calc(100dvh-2rem)] overflow-y-auto border border-border bg-card p-6 text-foreground sm:max-w-[760px] sm:p-8"><DialogHeader className="mb-7 pe-6"><DialogTitle>{stage.label}</DialogTitle><DialogDescription>{stage.state === "failed" ? "Needs attention" : stage.state === "complete" ? "Complete" : stage.state === "waiting" ? "Waiting" : "Run details"}</DialogDescription></DialogHeader><StageDetail stage={stage} run={run} />{canEdit && stage.state === "failed" && status === "failed" && <div className="mt-5 space-y-3"><Button variant="secondary" loading={pending} onClick={() => act(run.branch ? "recover" : "retry")}>{run.branch ? "Recover publication" : "Retry this run"}</Button>{error && <ErrorMessage>{error}</ErrorMessage>}</div>}<ExecutionTrace key={stage.id} events={stageEvents(run, stage.id)} state={stage.state} run={run} stageId={stage.id} live={live} /></DialogContent></Dialog>
    <ConfirmDialog open={!!confirm} onClose={() => setConfirm(null)} onConfirm={() => act(confirm)} pending={pending} error={error} title={confirm === "shipped" ? "Has this fix reached users?" : "Cancel this run?"} description={confirm === "shipped" ? "Mark the issue Done and send shipping emails to linked reporters who opted in, if enabled for this project." : "Stop this attempt. Issues moved by this run return to To do. Published PRs remain on GitHub."} confirmLabel={confirm === "shipped" ? "Mark shipped" : "Cancel run"} confirmVariant={confirm === "shipped" ? "primary" : "destructive"} />
  </section>;
}
function ProjectPullRequests({ project, uid, params, setParams }) {
  const root = `/pull-requests/${project._id}`;
  const canEdit = project.role !== "viewer";
  const { data, loading, error, reload } = useApiResource(root, uid);
  const board = useApiResource(`/workbench/${project._id}`, uid);
  const reloadBoard = board.reload;
  const refreshAll = useCallback(() => { reload(); reloadBoard(); }, [reload, reloadBoard]);
  const issueId = params.get("issue") || "";
  const [acceptance, setAcceptance] = useState("");
  const [pending, setPending] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const guard = useRef(false);
  const selectId = useId();
  const busy = data?.runs?.some(run => run.active);
  useEffect(() => { if (!busy) return; const timer = setInterval(reload, 8000); return () => clearInterval(timer); }, [busy, reload]);
  const issues = (board.data || []).filter(issue => !issue.deleted && issue.status !== "done");
  const issue = issues.find(item => item._id === issueId);
  const runId = params.get("run") || data?.runs?.[0]?._id;
  async function assess(event) {
    event.preventDefault(); if (guard.current) return;
    guard.current = true; setPending(true); setSubmitError("");
    try {
      const run = await apiRequest(`${root}/runs`, { uid, method: "POST", body: { issueId, acceptance } });
      setParams({ project: project._id, issue: issueId, run: run._id }); reload();
    } catch (error) { setSubmitError(error.message); }
    finally { guard.current = false; setPending(false); }
  }
  if (loading) return <LoadingState variant="pull-requests" />;
  if (error) return <LoadError onRetry={reload}>{error}</LoadError>;
  return <>
    {(!project.role || project.role === "owner") && <RepositoryConnection key={`${project._id}-${data.connection?.connectedAt || "new"}-${params.get("github") || ""}`} projectId={project._id} uid={uid} data={data} busy={busy} reload={reload} result={params.get("github")} />}
    {!data.connection && project.role && project.role !== "owner" && <EmptyState title="No repository yet" description="The project owner can connect one on this page." />}
    {data.connection && <>
      {canEdit && <section aria-label="New assessment" className="space-y-4 rounded-xl border border-border bg-card p-5 sm:p-6"><h2 className="text-base font-semibold">Start with one issue</h2>
        {board.error ? <LoadError onRetry={board.reload}>{board.error}</LoadError> : <form onSubmit={assess} className="space-y-4">
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(240px,0.8fr)_minmax(0,1.2fr)]">
            <div className="space-y-3"><div className="space-y-2"><p id={selectId} className="text-sm text-muted-foreground">Workbench issue</p><Select value={issueId} disabled={pending || board.loading || !issues.length || busy} onValueChange={value => { setParams(previous => { const next = new URLSearchParams(previous); next.set("issue", value); return next; }); setAcceptance(""); setSubmitError(""); }}><SelectTrigger aria-labelledby={selectId} placeholder={board.loading ? "Loading issues…" : issues.length ? "Choose an open issue" : "No open issues"} className="h-10 w-full rounded-md bg-background" /><SelectContent>{issues.map(item => <SelectItem key={item._id} value={item._id}>{item.title}</SelectItem>)}</SelectContent></Select></div>{issue?.description && <p className="break-words text-sm leading-6 text-muted-foreground">{issue.description}</p>}</div>
            <FormField as="textarea" label="Expected result" rows={3} maxLength={4000} minLength={20} required value={acceptance} disabled={pending || busy} onChange={event => setAcceptance(event.target.value)} placeholder="Describe the exact behavior this fix should produce." />
          </div>
          <ErrorMessage>{submitError}</ErrorMessage><div className="flex flex-wrap items-center justify-end gap-3">{busy && <p role="status" className="text-xs text-muted-foreground">A run is already in progress.</p>}<Button type="submit" loading={pending} disabled={!data.configured || !issue || acceptance.trim().length < 20 || busy}>Assess this issue</Button></div>
        </form>}
      </section>}
      {runId ? <RunDetail key={runId} runId={runId} projectId={project._id} uid={uid} canEdit={canEdit} refreshList={refreshAll} /> : <EmptyPipeline />}
    </>}

  </>;
}
export default function PullRequests() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useApiResource("/projects", user?.uid);
  const [params, setParams] = useSearchParams();
  const projects = data || [];
  const project = projects.find(item => item._id === params.get("project")) || projects[0];
  return <><WorkbenchTabs value="pull-requests" projectId={project?._id} /><PageHeader title="Pull requests" description="Turn a small feedback issue into a draft you can review." action={project && <ProjectPicker projects={projects} value={project._id} triggerClassName="bg-card hover:bg-card" onChange={value => setParams({ project: value })} />} />{loading ? <LoadingState variant="pull-requests" /> : error ? <LoadError onRetry={reload}>{error}</LoadError> : !project ? <EmptyState title="Create a project first" description="Connect a repository once your project has feedback to work on." /> : <ProjectPullRequests key={project._id} project={project} uid={user?.uid} params={params} setParams={setParams} />}</>;
}
