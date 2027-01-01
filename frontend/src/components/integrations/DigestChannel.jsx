import { useState } from "react";
import { toast } from "sonner";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import FormField from "@/components/shared/FormField";
import { ErrorMessage } from "@/components/shared/PageState";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/motion/checkbox";
import { useApiResource } from "@/hooks/use-api-resource";
import { apiRequest } from "@/lib/api";
import { SettingsGroup, SettingsRow } from "@/components/settings/SettingsGroup";
import { integrations } from "./catalog";
import MessagePreview from "./MessagePreview";
import { IntegrationDetail, LabelledSelect, useAction, when } from "./parts";

const about = {
  slack: "Posts a summary of new feedback to a channel your team already reads.",
  discord: "Posts a summary of new feedback to a Discord channel.",
  email: "Sends a summary of new feedback to your own inbox.",
};

function SlackChannelSelect({ projectId, uid, settings, disabled, onChange }) {
  const { data, error, loading, reload } = useApiResource(`/integrations/${projectId}/slack/channels`, uid);
  const [extra, setExtra] = useState([]);
  const [next, setNext] = useState(undefined);
  const more = useAction();
  const channels = [...new Map([...(data?.channels || []), ...extra].map((item) => [item.id, item])).values()];
  const options = channels.map((item) => ({ value: item.id, label: `#${item.name}${item.private ? " (private)" : ""}` }));
  const value = settings.slackChannelId || "";
  if (value && !options.some((item) => item.value === value)) options.unshift({ value, label: settings.slackChannel || "Current channel" });
  const loadMore = () => more.run("more", async () => {
    const page = await apiRequest(`/integrations/${projectId}/slack/channels?cursor=${encodeURIComponent(next ?? data.nextCursor)}`, { uid });
    setExtra((previous) => [...previous, ...page.channels]);
    setNext(page.nextCursor);
  });
  return <div className="w-full min-w-0 space-y-2 sm:w-48">
    <LabelledSelect hideLabel label="Channel" value={value} onChange={onChange} options={options} disabled={disabled || loading || !!error} />
    {loading && <p className="text-xs text-muted-foreground">Loading channels…</p>}
    <ErrorMessage>{error || more.error}</ErrorMessage>
    {error ? <Button variant="secondary" size="compact" onClick={reload}>Try again</Button> : (next ?? data?.nextCursor) && <Button variant="ghost" size="compact" loading={!!more.pending} onClick={loadMore}>Load more channels</Button>}
  </div>;
}

/** Slack, Discord and email all do the same job: send a digest on a schedule. */
export default function DigestChannel({ channel, project, settings, uid, onSaved }) {
  const { name, logo } = integrations[channel];
  const state = settings[channel] || {};
  const path = `/integrations/${project._id}/${channel}`;
  const { pending, error, setError, run } = useAction();
  const [address, setAddress] = useState("");
  const [adding, setAdding] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const connected = channel === "email" ? settings.emailReady : channel === "slack" ? settings.slackConnected : settings.discordConnected;
  // An old schedule still needs switching off when its destination has gone.
  const adjustable = connected || state.enabled;
  const save = (change, notice) => run("save", async () => {
    onSaved(await apiRequest(path, { uid, method: "PUT", body: { enabled: !!state.enabled, cadence: state.cadence || "daily", ...change } }));
    if (notice) toast.success(notice);
  });
  const install = () => run("connect", async () => { window.location.assign((await apiRequest(`${path}/install`, { uid, method: "POST" })).url); });
  const test = () => run("test", async () => toast.success((await apiRequest(`${path}/test`, { uid, method: "POST", signal: AbortSignal.timeout(60000) })).message));
  const connect = async (event) => {
    event.preventDefault();
    if (await save({ webhook: address.trim(), enabled: true }, "Discord connected. Digests are on.")) { setAddress(""); setAdding(false); }
  };
  const disconnect = async () => { if (await save({ enabled: false, disconnect: true }, `${name} disconnected.`)) setDisconnecting(false); };

  const place = channel === "email" ? `Goes to ${settings.emailAddress}.` : channel === "slack" ? `Posts to ${[settings.slackChannel && `#${settings.slackChannel.replace(/^#/, "")}`, settings.slackWorkspace].filter(Boolean).join(" in ") || "your workspace"}.` : "Posts to the channel you chose in Discord.";
  const unavailable = channel === "slack" ? !settings.slackInstallReady : channel === "email" && !settings.emailReady;
  const sent = [state.lastSentAt ? `Last sent ${when(state.lastSentAt)}.` : "Nothing sent yet.", state.enabled && state.nextRunAt && `Next check ${when(state.nextRunAt)}.`].filter(Boolean).join(" ");
  const action = connected
    ? <Button variant="secondary" loading={pending === "test"} disabled={!!pending} onClick={test}>Send a test</Button>
    : unavailable ? <span className="text-[13px] text-muted-foreground">Not set up on this server</span>
      : channel === "slack" ? <Button loading={pending === "connect"} onClick={install}>Connect Slack</Button>
        : !adding && <Button onClick={() => setAdding(true)}>Connect Discord</Button>;

  return <><IntegrationDetail logo={logo} title={name} description={connected ? place : about[channel]} action={action} error={state.error} preview={<MessagePreview channel={channel} project={project} />}>
    {(adjustable || adding || (error && !disconnecting)) && <>
      {adding && !connected && <form onSubmit={connect} className="space-y-4 rounded-xl border border-border p-5">
        <FormField label="Discord webhook address" type="url" required autoComplete="off" value={address} onChange={(event) => setAddress(event.target.value)} placeholder="https://discord.com/api/webhooks/…" />
        <p className="text-[13px] leading-5 text-muted-foreground">In Discord, open the channel’s settings, choose Integrations, then Webhooks, and copy the address of a new one.</p>
        <div className="flex gap-2"><Button type="submit" loading={pending === "save"} disabled={!address.trim()}>Connect</Button><Button variant="ghost" disabled={!!pending} onClick={() => { setAdding(false); setError(""); }}>Cancel</Button></div>
      </form>}
      {!disconnecting && <ErrorMessage>{error}</ErrorMessage>}
      {adjustable && <SettingsGroup title="Delivery">
        <div className="px-5 py-4"><Checkbox label="Send digests" description="Quiet periods are skipped, so you only hear when there’s something new." checked={!!state.enabled} disabled={!!pending || (!connected && !state.enabled)} onCheckedChange={(enabled) => save({ enabled })} /></div>
        {channel === "slack" && settings.slackCanChooseChannel && <SettingsRow label="Channel"><SlackChannelSelect projectId={project._id} uid={uid} settings={settings} disabled={!!pending} onChange={(channelId) => save({ channelId })} /></SettingsRow>}
        <SettingsRow label="How often"><LabelledSelect hideLabel label="How often" className="w-full sm:w-48" value={state.cadence || "daily"} disabled={!!pending} onChange={(cadence) => save({ cadence })} options={[{ value: "hourly", label: "Every hour" }, { value: "daily", label: "Once a day" }]} /></SettingsRow>
        <p className="px-5 py-3 text-[13px] leading-5 text-muted-foreground">{sent}</p>
      </SettingsGroup>}
      {connected && channel !== "email" && <div className="-ms-3 flex flex-wrap">
        {channel === "slack" && settings.slackInstallReady && <Button variant="ghost" disabled={!!pending} onClick={install}>Change workspace</Button>}
        <Button variant="ghost" disabled={!!pending} onClick={() => { setError(""); setDisconnecting(true); }}>Disconnect</Button>
      </div>}
    </>}
  </IntegrationDetail>
    <ConfirmDialog open={disconnecting} onClose={() => setDisconnecting(false)} onConfirm={disconnect} pending={!!pending} error={error} title={`Disconnect ${name}?`} description={`This project stops posting to ${name}. You can connect it again anytime.`} confirmLabel="Disconnect" />
  </>;
}
