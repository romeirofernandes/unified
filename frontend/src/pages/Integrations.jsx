import ProjectPicker from "@/components/shared/ProjectPicker";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import { Delete01Icon } from "@hugeicons/core-free-icons";
import { useCallback, useEffect, useId, useState } from "react";
import { useSearchParams } from "react-router-dom";
import PageHeader from "@/components/shared/PageHeader";
import { Select, SelectTrigger, SelectContent, SelectItem } from "@/components/ui/select";
import ToastNotice from "@/components/shared/ToastNotice";
import { ErrorMessage, LoadingState, EmptyState, LoadError } from "@/components/shared/PageState";
import { Button } from "@/components/ui/button";
import IconButton from "@/components/shared/IconButton";
import { Checkbox } from "@/components/motion/checkbox";
import { useAuth } from "@/hooks/use-auth";
import { useApiResource } from "@/hooks/use-api-resource";
import { apiRequest } from "@/lib/api";
import SettingsSection from "@/components/settings/SettingsSection";

function IntegrationSelect({ label, value, onChange, options, disabled = false }) {
  const id = useId();
  return <div className="flex min-w-0 flex-col gap-2">
    <p id={id} className="text-sm text-muted-foreground">{label}</p>
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger aria-labelledby={id} className="h-10 w-full rounded-lg" />
      <SelectContent>{options.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
    </Select>
  </div>;
}

function SlackChannelSelect({ project, uid, value, onChange, currentName, disabled }) {
  const { data, error, loading, reload } = useApiResource(`/integrations/${project._id}/slack/channels`, uid);
  const [extra, setExtra] = useState([]);
  const [next, setNext] = useState(undefined);
  const [loadingMore, setLoadingMore] = useState(false);
  const [pageError, setPageError] = useState("");
  const entries = [...(data?.channels || []), ...extra];
  const channels = [...new Map(entries.map((item) => [item.id, item])).values()];
  const options = channels.map((item) => ({ value: item.id, label: `#${item.name}${item.private ? " · Private" : ""}` }));
  if (value && !options.some((item) => item.value === value)) options.unshift({ value, label: currentName || "Current channel" });
  async function loadMore() {
    setLoadingMore(true); setPageError("");
    try {
      const page = await apiRequest(`/integrations/${project._id}/slack/channels?cursor=${encodeURIComponent(next ?? data.nextCursor)}`, { uid });
      setExtra((previous) => [...previous, ...page.channels]);
      setNext(page.nextCursor);
    } catch (error) { setPageError(error.message); }
    finally { setLoadingMore(false); }
  }
  return <div className="space-y-2">
    <IntegrationSelect label="Channel" value={value} onChange={onChange} options={options} disabled={disabled || loading || !!error} />
    {loading && <p className="text-xs text-muted-foreground">Loading channels…</p>}
    <ErrorMessage>{error || pageError}</ErrorMessage>
    {error ? <Button variant="secondary" onClick={reload}>Try again</Button> : (next ?? data?.nextCursor) && <Button variant="ghost" disabled={loadingMore} onClick={loadMore}>Load more channels</Button>}
  </div>;
}

const date = (value) => value ? new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "Not yet";

function Channel({ channel, project, settings, uid, onSaved }) {
  const state = settings[channel] || {};
  const [enabled, setEnabled] = useState(state.enabled || false);
  const [cadence, setCadence] = useState(state.cadence || "daily");
  const [destination, setDestination] = useState(settings.slackChannelId || "");
  const [pending, setPending] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const dismissMessage = useCallback(() => setMessage(""), []);
  const slack = channel === "slack";
  const ready = slack ? settings.slackConnected : settings.emailReady;
  // Nothing to schedule until there is somewhere to send it, unless an old schedule still needs switching off.
  const adjustable = ready || state.enabled;
  const dirty = enabled !== !!state.enabled || cadence !== (state.cadence || "daily") || (slack && destination !== (settings.slackChannelId || ""));
  async function save(disconnect = false) {
    setPending(true); setError(""); setMessage("");
    try {
      const data = await apiRequest(`/integrations/${project._id}/${channel}`, { uid, method: "PUT", body: { enabled, cadence, disconnect, ...(slack && destination ? { channelId: destination } : {}) } });
      onSaved(data);
      if (disconnect) { setEnabled(false); setDestination(""); setDisconnecting(false); }
      setMessage(disconnect ? "Slack disconnected." : "Saved. Digests include new feedback from now on; empty periods are skipped.");
    } catch (error) { setError(error.message); }
    finally { setPending(false); }
  }
  async function installSlack() {
    setPending(true); setError(""); setMessage("");
    try {
      const { url } = await apiRequest(`/integrations/${project._id}/slack/install`, { uid, method: "POST" });
      window.location.assign(url);
    } catch (error) { setError(error.message); setPending(false); }
  }
  async function test() {
    setPending(true); setError(""); setMessage("");
    try {
      const data = await apiRequest(`/integrations/${project._id}/${channel}/test`, { uid, method: "POST", signal: AbortSignal.timeout(60000) });
      setMessage(data.message);
    } catch (error) { setError(error.message); }
    finally { setPending(false); }
  }
  return <SettingsSection id={`digest-${channel}`} title={slack ? <span className="flex items-center gap-2"><img src="/logos/slack.svg" alt="" className="size-5" />Slack</span> : <span className="flex items-center gap-2"><img src="/logos/gmail.svg" alt="" className="size-5" />Email</span>} description={slack ? "Keep your team up to date in a channel, with a digest of new feedback." : "Get a digest in your account’s inbox, without checking the dashboard."}>
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">{slack ? settings.slackConnected ? `${settings.slackWorkspace || "Workspace connected"}${settings.slackChannel ? ` · ${settings.slackChannel}` : ""}` : "Connect a workspace" : settings.emailAddress}</p>
        {slack && settings.slackConnected && <IconButton variant="destructive-ghost" icon={Delete01Icon} label="Disconnect Slack" onClick={() => { setError(""); setDisconnecting(true); }} disabled={pending} />}
      </div>
      {slack ? <div className="space-y-2">
        <Button variant="secondary" onClick={installSlack} disabled={pending || !settings.slackInstallReady}><span className="inline-flex items-center gap-2"><img src="/logos/slack.svg" alt="" className="size-4" />{settings.slackConnected ? settings.slackCanChooseChannel ? "Change workspace" : "Reconnect Slack" : "Install in workspace"}</span></Button>
        {!settings.slackInstallReady && <p className="text-[13px] leading-5 text-muted-foreground">Slack installation hasn’t been configured for this workspace yet.</p>}
      </div> : !settings.emailReady && <p className="text-[13px] leading-5 text-muted-foreground">Email delivery hasn’t been configured for this workspace yet.</p>}
      {slack && settings.slackConnected && (settings.slackCanChooseChannel
        ? <SlackChannelSelect project={project} uid={uid} value={destination} onChange={setDestination} currentName={settings.slackChannel} disabled={pending} />
        : <p className="text-xs text-muted-foreground">Reconnect Slack to choose channels here.</p>)}
      {adjustable && <><div className="grid items-end gap-4 sm:grid-cols-2">
        <IntegrationSelect label="Digest frequency" value={cadence} onChange={setCadence} disabled={pending} options={[{ value: "hourly", label: "Every hour" }, { value: "daily", label: "Every 24 hours" }]} />
        <div className="flex h-10 items-center"><Checkbox label="Send feedback digests" checked={enabled} onCheckedChange={setEnabled} disabled={pending || (!ready && !enabled)} /></div>
      </div>
      <dl className="grid gap-3 border-y border-border py-4 text-xs sm:grid-cols-2">
        <div><dt className="text-muted-foreground">Next check</dt><dd className="mt-1">{state.enabled ? date(state.nextRunAt) : "Delivery paused"}</dd></div>
        <div><dt className="text-muted-foreground">Last delivered</dt><dd className="mt-1">{date(state.lastSentAt)}{state.lastSentAt ? ` · ${state.lastCount} responses` : ""}</dd></div>
      </dl></>}
      {state.error && <ErrorMessage>{state.error}</ErrorMessage>}
      <ErrorMessage>{error}</ErrorMessage>
      <ConfirmDialog open={disconnecting} onClose={() => setDisconnecting(false)} title="Disconnect Slack?" description="Slack digests for this project will stop. You can reconnect the workspace anytime." confirmLabel="Disconnect Slack" pending={pending} error={error} onConfirm={() => save(true)} />
      <ToastNotice message={message} onClose={dismissMessage} />
      {adjustable && <div className="flex flex-wrap gap-2">
        <Button onClick={() => save()} disabled={pending || !dirty}>Save {slack ? "Slack" : "email"}</Button>
        <Button variant="secondary" onClick={test} disabled={pending || !ready || dirty}>Send test digest</Button>
      </div>}
    </div>
  </SettingsSection>;
}
function ProjectConnections({ project, uid }) {
  const { data, loading, error, reload, setData } = useApiResource(`/integrations/${project._id}`, uid);
  if (loading) return <LoadingState variant="integrations" />;
  if (error) return <LoadError onRetry={reload}>{error}</LoadError>;
  if (project.role && project.role !== "owner") {
    const digests = [data.slack?.enabled && "Slack", data.email?.enabled && "email"].filter(Boolean).join(" and ");
    return <EmptyState title="The owner manages these" description={digests ? `New feedback goes out as a digest by ${digests}.` : "No digests are set up for this project yet."} />;
  }
  return <div className="space-y-6 divide-y divide-border *:pb-6 *:last:pb-0">
    <Channel channel="slack" project={project} settings={data} uid={uid} onSaved={setData} />
    <Channel channel="email" project={project} settings={data} uid={uid} onSaved={setData} />
  </div>;
}
export default function Integrations() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useApiResource("/projects", user?.uid);
  const [params, setParams] = useSearchParams();
  const [toast, setToast] = useState(() => ({ connected: "Slack connected. Choose your schedule and enable digests.", cancelled: "Slack installation cancelled.", error: "Slack installation failed. Please try again." })[params.get("slack")] || "");
  const dismissToast = useCallback(() => setToast(""), []);
  useEffect(() => {
    if (!params.has("slack")) return;
    const next = new URLSearchParams(params);
    next.delete("slack");
    setParams(next, { replace: true });
  }, [params, setParams]);
  const projects = data || [];
  const project = projects.find((item) => item._id === params.get("project")) || projects[0];
  const selector = project && <ProjectPicker projects={projects} value={project._id} onChange={(value) => setParams({ project: value }, { replace: true })} />;
  return <>
    <PageHeader title="Integrations" description="Bring feedback summaries to your team, in Slack or your inbox." action={selector} />
    <ToastNotice message={toast} onClose={dismissToast} />
    {loading ? <LoadingState variant="integrations" /> : error ? <LoadError onRetry={reload}>{error}</LoadError> : !projects.length ? <EmptyState title="Create a project first" description="Once you have a project, you can connect Slack and email digests here." /> : <ProjectConnections key={project._id} project={project} uid={user?.uid} />}
  </>;
}
