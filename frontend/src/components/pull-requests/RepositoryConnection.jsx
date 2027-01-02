import { useEffect, useId, useRef, useState } from "react";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import { ErrorMessage } from "@/components/shared/PageState";
import { Button } from "@/components/ui/button";
import { Select, SelectTrigger, SelectContent, SelectItem } from "@/components/ui/select";
import ProofCheck from "./ProofCheck";
import { apiRequest } from "@/lib/api";
import { forgetResource } from "@/lib/resource-cache";

const messages = {
  expired: "That link expired. Reconnect to get your repositories back.",
  error: "GitHub couldn’t finish connecting. Check the app’s access there, then reconnect.",
  denied: "GitHub authorization was cancelled. Reconnect whenever you’re ready.",
  install_required: "Allow at least one repository on GitHub, then reconnect.",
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
  const connected = !!data.connection;
  const first = !options.length;
  // The list keeps itself current: once on opening, then each time you come back to this tab.
  const atGithub = useRef(false);
  const lastRead = useRef(0);
  const returned = useRef(null);
  useEffect(() => {
    returned.current = async () => {
      if (!data.configured || guard.current) return;
      const changing = atGithub.current;
      if (!changing && Date.now() - lastRead.current < 10000) return;
      atGithub.current = false; lastRead.current = Date.now();
      const known = new Set(options.map((item) => item.repository));
      const fresh = await apiRequest(`/pull-requests/${projectId}/repositories`, { uid, method: "POST", body: {} }).catch(() => null);
      const added = fresh?.repositories?.some((item) => !known.has(item.repository));
      if (added || (fresh && fresh.repositories.length !== known.size)) reload();
      if (added) return;
      // Repositories outside your own account only show after GitHub confirms you again. It comes straight back here.
      if (changing && !first && !busy) mutate("authorize");
    };
  });
  useEffect(() => {
    const check = () => { if (document.visibilityState === "visible") returned.current(); };
    check();
    window.addEventListener("focus", check); document.addEventListener("visibilitychange", check);
    return () => { window.removeEventListener("focus", check); document.removeEventListener("visibilitychange", check); };
  }, []);
  return <section aria-label="Repository connection" className="space-y-5">
    {!data.configured ? <p className="text-sm leading-6 text-muted-foreground">GitHub isn’t available on this server. Ask whoever runs it to turn it on.</p> : <>
      {!first && <div className="space-y-1.5">
        <p id={labelId} className="text-[13px] leading-5">Repository for this project</p>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
          <div className="min-w-0 flex-1"><Select value={selected} onValueChange={setSelected} disabled={pending || busy}><SelectTrigger aria-labelledby={labelId} className="h-10 w-full rounded-lg bg-card" placeholder="Choose a repository" /><SelectContent>{options.map(item => <SelectItem key={item.repositoryId} value={String(item.repositoryId)}>{item.repository}</SelectItem>)}</SelectContent></Select></div>
          {selected && selected !== String(current || "") && <Button className="h-10 shrink-0" disabled={pending || busy} loading={pending} onClick={() => mutate("save")}>Use repository</Button>}
        </div>
        <p className="text-xs leading-5 text-muted-foreground">Can’t see yours? Allow it on GitHub and it’ll be here when you come back.</p>
      </div>}
      {connected && <ProofCheck projectId={projectId} uid={uid} value={data.connection.requiredCheck} reload={reload} />}
    </>}
    <div className={`flex flex-wrap items-center gap-2 ${connected ? "border-t border-border pt-4" : first ? "justify-center" : ""}`}>
      {data.installUrl && <Button asChild variant={first && !accessOpened ? "primary" : "secondary"}><a href={data.installUrl} target="_blank" rel="noreferrer" onClick={() => { setAccessOpened(true); atGithub.current = true; }}>{first ? "Install GitHub App" : "Manage GitHub access"}</a></Button>}
      {data.configured && (first || messages[result]) && <Button variant={first && accessOpened ? "primary" : "secondary"} loading={pending} disabled={busy} onClick={() => mutate("authorize")}>{first ? "Connect GitHub" : "Reconnect GitHub"}</Button>}
      {connected && <Button variant="destructive-outline" className="ms-auto" disabled={pending || busy} onClick={() => setDisconnecting(true)}>Disconnect</Button>}
    </div>
    {busy && <p className="text-xs leading-5 text-muted-foreground">A fix is running, so these are locked until it’s done.</p>}
    {messages[result] && <p role="alert" className="text-sm text-destructive">{messages[result]}</p>}
    <ErrorMessage>{error}</ErrorMessage>
    <ConfirmDialog open={disconnecting} onClose={() => setDisconnecting(false)} onConfirm={() => mutate("disconnect")} pending={pending} error={error} title={`Disconnect ${data.connection?.repository || "this repository"}?`} description="This project stops opening pull requests there. Pull requests that are already open stay on GitHub, and your other projects aren’t affected." confirmLabel="Disconnect" />
  </section>;
}
