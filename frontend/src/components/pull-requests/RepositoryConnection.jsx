import { useId, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { GithubIcon } from "@hugeicons/core-free-icons";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import { ErrorMessage } from "@/components/shared/PageState";
import { Button } from "@/components/ui/button";
import { Select, SelectTrigger, SelectContent, SelectItem } from "@/components/ui/select";
import ProofCheck from "./ProofCheck";
import { apiRequest } from "@/lib/api";
import { forgetResource } from "@/lib/resource-cache";

const messages = {
  expired: "That link expired. Refresh repositories to reconnect with GitHub.",
  error: "GitHub couldn’t finish connecting. Check app access, then refresh repositories.",
  denied: "GitHub authorization was cancelled. You can reconnect below.",
  install_required: "Allow repository access on GitHub, then refresh the repository list.",
};
export default function RepositoryConnection({ projectId, uid, data, busy, reload, result }) {
  const options = data.repositories?.length ? data.repositories : data.connection ? [{ repositoryId: data.connection.repository, repository: data.connection.repository }] : [];
  const current = options.find(item => item.repository === data.connection?.repository)?.repositoryId;
  const [selected, setSelected] = useState(current ? String(current) : options.length === 1 ? String(options[0].repositoryId) : "");
  const [accessOpened, setAccessOpened] = useState(["installed", "expired", "error", "denied", "repositories"].includes(result));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [disconnecting, setDisconnecting] = useState(false);
  const guard = useRef(false);
  const labelId = useId();
  async function mutate(action) {
    if (guard.current) return;
    guard.current = true; setPending(true); setError("");
    try {
      if (action === "authorize") {
        const response = await apiRequest(`/pull-requests/${projectId}/connect`, { uid, method: "POST", body: {} });
        window.location.assign(response.url); return;
      }
      await apiRequest(`/pull-requests/${projectId}/connection${action === "save" ? "/repository" : ""}`, { uid, method: action === "save" ? "PUT" : "DELETE", ...(action === "save" ? { body: { repositoryId: Number(selected) } } : {}) });
      forgetResource(`/pull-requests/${projectId}/checks`, uid);
      setDisconnecting(false); reload();
    } catch (error) { setError(error.message); }
    finally { guard.current = false; setPending(false); }
  }
  return <section aria-label="Repository connection" className="space-y-4 rounded-xl border border-border bg-card p-5 sm:p-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-lg border border-border bg-background"><HugeiconsIcon icon={GithubIcon} size={20} strokeWidth={1.6} /></span>
        <div className="min-w-0">
          <h2 className="truncate text-[15px] leading-6 font-semibold">{data.connection?.repository || "Repository"}</h2>
          <p className="flex items-center gap-1.5 text-xs leading-5 text-muted-foreground">{data.connection ? <><span aria-hidden="true" className="size-1.5 rounded-full bg-success" />Connected to {data.connection.defaultBranch}</> : "Not connected yet"}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {data.installUrl && <Button asChild variant={!options.length && !accessOpened ? "primary" : "secondary"}><a href={data.installUrl} target="_blank" rel="noreferrer" onClick={() => setAccessOpened(true)}>{options.length ? "Manage GitHub access" : "Install GitHub App"}</a></Button>}
        <Button variant={!options.length && accessOpened ? "primary" : "secondary"} loading={pending} disabled={!data.configured || busy} onClick={() => mutate("authorize")}>{options.length ? "Refresh repositories" : "Connect GitHub"}</Button>
        {data.connection && <Button variant="destructive-outline" disabled={pending || busy} onClick={() => setDisconnecting(true)}>Disconnect</Button>}
      </div>
    </div>
    {data.configured ? <>
      <div className="space-y-2">
        <p id={labelId} className="text-sm text-muted-foreground">Repository for this project</p>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1"><Select value={selected} onValueChange={setSelected} disabled={pending || busy || !options.length}><SelectTrigger aria-labelledby={labelId} className="h-10 w-full rounded-md bg-background" placeholder={options.length ? "Choose a repository" : "Connect GitHub to load repositories"} /><SelectContent>{options.map(item => <SelectItem key={item.repositoryId} value={String(item.repositoryId)}>{item.repository}</SelectItem>)}</SelectContent></Select></div>
        {selected && selected !== String(current || "") && <Button className="h-10 shrink-0" disabled={pending || busy} loading={pending} onClick={() => mutate("save")}>Use repository</Button>}
        </div>
      </div>
      {data.connection && <ProofCheck projectId={projectId} uid={uid} value={data.connection.requiredCheck} reload={reload} />}
      <p className="text-xs leading-5 text-muted-foreground">On GitHub, choose <strong className="font-medium text-foreground">All repositories</strong> for future projects, or keep previous selections checked when adding a repository. Refresh this list after changing access.</p>
    </> : <p className="text-sm text-muted-foreground">GitHub connection is unavailable. Ask your workspace administrator to enable it.</p>}
    {messages[result] && <p role="alert" className="text-sm text-destructive">{messages[result]}</p>}
    <ErrorMessage>{error}</ErrorMessage>
    <ConfirmDialog open={disconnecting} onClose={() => setDisconnecting(false)} onConfirm={() => mutate("disconnect")} pending={pending} error={error} title={`Disconnect ${data.connection?.repository || "this repository"}?`} description="This project stops opening pull requests there. Pull requests that are already open stay on GitHub, and your other projects aren’t affected." confirmLabel="Disconnect" />
  </section>;
}
