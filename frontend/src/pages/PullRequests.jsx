import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import GithubMark from "@/components/shared/GithubMark";
import NewFix from "@/components/pull-requests/NewFix";
import RepositoryConnection from "@/components/pull-requests/RepositoryConnection";
import RunDetail from "@/components/pull-requests/RunDetail";
import RunList from "@/components/pull-requests/RunList";
import PageHeader from "@/components/shared/PageHeader";
import { EmptyState, LoadError, LoadingState } from "@/components/shared/PageState";
import ProjectPicker from "@/components/shared/ProjectPicker";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useApiResource } from "@/hooks/use-api-resource";
import { useAuth } from "@/hooks/use-auth";
import { groupRuns, isReplaced } from "@/lib/pull-request-status";

const panel = "flex min-h-0 flex-1 overflow-hidden rounded-xl border border-border bg-card";

function ProjectPullRequests({ project, uid, params, setParams }) {
  const root = `/pull-requests/${project._id}`;
  const canEdit = project.role !== "viewer";
  const isOwner = !project.role || project.role === "owner";
  const result = params.get("github");
  const { data, loading, error, reload } = useApiResource(root, uid);
  const board = useApiResource(`/workbench/${project._id}`, uid);
  const reloadBoard = board.reload;
  const refreshAll = useCallback(() => { reload(); reloadBoard(); }, [reload, reloadBoard]);
  // Coming back from GitHub with something left to do reopens the settings.
  const [settings, setSettings] = useState(!!result && result !== "connected");
  // Gone from here at once, while the list is read again.
  const [deleted, setDeleted] = useState([]);
  const runs = (data?.runs || []).filter((run) => !deleted.includes(run._id));
  const busy = runs.some((run) => run.active);
  useEffect(() => { if (!busy) return; const timer = setInterval(reload, 8000); return () => clearInterval(timer); }, [busy, reload]);
  if (loading) return <LoadingState variant="pull-requests" />;
  if (error) return <LoadError onRetry={reload}>{error}</LoadError>;

  const go = (next, options) => setParams({ project: project._id, ...next }, options);
  const connection = <RepositoryConnection key={`${data.connection?.connectedAt || "new"}-${result || ""}`} projectId={project._id} uid={uid} data={data} busy={busy} reload={reload} result={result} />;
  if (!data.connection) return <div className={`${panel} items-center justify-center overflow-y-auto px-5 py-12`}>
    {isOwner ? <div className="w-full max-w-md space-y-6 text-center">
      <span aria-hidden="true" className="mx-auto grid size-12 place-items-center rounded-xl bg-muted"><GithubMark className="size-6" /></span>
      <div className="space-y-1.5"><h2 className="font-heading text-2xl leading-8 font-semibold tracking-[-0.022em] text-balance">Connect a repository</h2><p className="text-sm leading-6 text-pretty text-muted-foreground">We’ll open draft pull requests there for the issues you choose. You always review and merge them yourself.</p></div>
      <div className="text-start">{connection}</div>
    </div> : <EmptyState title="No repository yet" description="The project owner can connect one on this page." />}
  </div>;

  const runId = params.get("run");
  const composing = canEdit && !runId && (params.has("new") || params.has("issue") || !runs.length);
  const selectedId = composing ? null : runId || groupRuns(runs)[0]?.runs[0]._id;
  const explicit = !!runId || (composing && (params.has("new") || params.has("issue")));
  return <div className={`${panel} flex-col lg:flex-row`}>
    <section aria-label="Fixes" className={`min-h-0 min-w-0 flex-1 flex-col lg:flex lg:w-[320px] lg:flex-none lg:border-e lg:border-border ${explicit ? "hidden" : "flex"}`}>
      <RunList runs={runs} selectedId={selectedId} explicit={explicit} canCreate={canEdit} connection={data.connection} onRepository={isOwner ? () => setSettings(true) : undefined} onCreate={() => go({ new: "1" })} onSelect={(run) => go({ run })} />
    </section>
    <section aria-label={composing ? "New fix" : "Selected fix"} className={`min-h-0 min-w-0 flex-1 flex-col lg:flex ${explicit ? "flex" : "hidden"}`}>
      {composing ? <NewFix projectId={project._id} uid={uid} board={board} configured={data.configured} busy={busy} issueId={params.get("issue") || ""} onIssue={(issue) => go({ issue }, { replace: true })} onStarted={(run) => { go({ run: run._id }); reload(); }} onBack={() => go({})} />
        : selectedId ? <RunDetail key={selectedId} runId={selectedId} projectId={project._id} uid={uid} canEdit={canEdit} replaced={isReplaced(runs.find((run) => run._id === selectedId) || {}, runs)} refreshList={refreshAll} onBack={() => go({})} onCreate={() => go({ new: "1" })} onDeleted={(id) => { setDeleted((ids) => [...ids, id]); go({}, { replace: true }); refreshAll(); }} />
          : <div className="flex flex-1 items-center justify-center"><EmptyState title="No fixes yet" description="When someone on the team starts one, you can follow it here." /></div>}
    </section>
    <Dialog open={settings && isOwner} onOpenChange={(open) => { setSettings(open); if (!open && result) setParams((previous) => { const next = new URLSearchParams(previous); next.delete("github"); return next; }, { replace: true }); }}>
      <DialogContent size="lg"><DialogHeader className="mb-5"><DialogTitle>Repository</DialogTitle><DialogDescription>Where draft pull requests are opened for {project.name}.</DialogDescription></DialogHeader>{connection}</DialogContent>
    </Dialog>
  </div>;
}

export default function PullRequests() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useApiResource("/projects", user?.uid);
  const [params, setParams] = useSearchParams();
  const projects = data || [];
  const project = projects.find((item) => item._id === params.get("project")) || projects[0];
  return <>
    <PageHeader title="Pull requests" description="Turn an issue into a draft pull request you can review." action={project && <ProjectPicker projects={projects} value={project._id} triggerClassName="bg-card hover:bg-card" onChange={(value) => setParams({ project: value })} />} />
    {loading ? <LoadingState variant="pull-requests" /> : error ? <LoadError onRetry={reload}>{error}</LoadError>
      : !project ? <EmptyState title="Create a project first" description="Connect a repository once your project has feedback to work on." />
        : <ProjectPullRequests key={project._id} project={project} uid={user?.uid} params={params} setParams={setParams} />}
  </>;
}
