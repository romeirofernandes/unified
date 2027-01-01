import { useState } from "react";
import { toast } from "sonner";
import { DiscordIcon } from "@hugeicons/core-free-icons";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import FormField from "@/components/shared/FormField";
import { ErrorMessage } from "@/components/shared/PageState";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/motion/checkbox";
import { useApiResource } from "@/hooks/use-api-resource";
import { apiRequest } from "@/lib/api";
import { IntegrationCard, LabelledSelect, useAction, when } from "./parts";

const kinds = {
  slack: { name: "Slack", logo: "/logos/slack.svg", about: "Post new feedback to a channel." },
  discord: { name: "Discord", icon: DiscordIcon, about: "Post new feedback to a Discord channel." },
  email: { name: "Email", logo: "/logos/gmail.svg", about: "Get new feedback in your own inbox." },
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
  return <div className="min-w-0 space-y-2">
    <LabelledSelect label="Channel" value={value} onChange={onChange} options={options} disabled={disabled || loading || !!error} />
    {loading && <p className="text-xs text-muted-foreground">Loading channels…</p>}
    <ErrorMessage>{error || more.error}</ErrorMessage>
    {error ? <Button variant="secondary" size="compact" onClick={reload}>Try again</Button> : (next ?? data?.nextCursor) && <Button variant="ghost" size="compact" loading={!!more.pending} onClick={loadMore}>Load more channels</Button>}
  </div>;
}

/** Slack, Discord and email all do the same job: send a digest on a schedule. */
export default function DigestChannel({ channel, project, settings, uid, onSaved }) {
  const { name, icon, logo, about } = kinds[channel];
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

  const place = channel === "email" ? settings.emailAddress : channel === "slack" ? [settings.slackWorkspace, settings.slackChannel && `#${settings.slackChannel.replace(/^#/, "")}`].filter(Boolean).join(", ") || "Workspace connected" : "Sends to the channel you chose in Discord.";
  const unavailable = channel === "slack" ? !settings.slackInstallReady : channel === "email" && !settings.emailReady;
  const action = connected
    ? channel !== "email" && <Button variant="destructive-outline" disabled={!!pending} onClick={() => { setError(""); setDisconnecting(true); }}>Disconnect</Button>
    : unavailable ? <span className="text-[13px] text-muted-foreground">Not set up on this server</span>
      : channel === "slack" ? <Button variant="secondary" loading={pending === "connect"} onClick={install}>Connect</Button>
        : !adding && <Button variant="secondary" onClick={() => setAdding(true)}>Connect</Button>;

  return <IntegrationCard icon={icon} logo={logo} title={name} connected={connected} description={connected ? place : about} action={action} error={state.error}>
    {(adjustable || adding) && <>
      {adding && !connected && <form onSubmit={connect} className="space-y-3">
        <FormField label="Discord webhook address" type="url" required autoComplete="off" value={address} onChange={(event) => setAddress(event.target.value)} placeholder="https://discord.com/api/webhooks/…" />
        <p className="text-[13px] leading-5 text-muted-foreground">In Discord, open the channel’s settings, choose Integrations, then Webhooks, and copy the address of a new one.</p>
        <div className="flex gap-2"><Button type="submit" loading={pending === "save"} disabled={!address.trim()}>Connect</Button><Button variant="ghost" disabled={!!pending} onClick={() => { setAdding(false); setError(""); }}>Cancel</Button></div>
      </form>}
      {adjustable && <>
        <Checkbox label="Send digests" description="Skips quiet periods, so you only hear when there’s something new." checked={!!state.enabled} disabled={!!pending || (!connected && !state.enabled)} onCheckedChange={(enabled) => save({ enabled })} />
        <div className="grid items-start gap-4 @lg/card:grid-cols-2">
          {channel === "slack" && settings.slackCanChooseChannel && <SlackChannelSelect projectId={project._id} uid={uid} settings={settings} disabled={!!pending} onChange={(channelId) => save({ channelId })} />}
          <LabelledSelect label="Digest frequency" value={state.cadence || "daily"} disabled={!!pending} onChange={(cadence) => save({ cadence })} options={[{ value: "hourly", label: "Every hour" }, { value: "daily", label: "Every 24 hours" }]} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[13px] leading-5 text-muted-foreground">{state.lastSentAt ? `Last sent ${when(state.lastSentAt)}` : "Nothing sent yet"}{state.enabled && state.nextRunAt ? `. Next check ${when(state.nextRunAt)}` : ""}</p>
          <div className="ms-auto flex gap-2">
            {channel === "slack" && connected && settings.slackInstallReady && <Button variant="ghost" disabled={!!pending} onClick={install}>Change workspace</Button>}
            <Button variant="secondary" loading={pending === "test"} disabled={!!pending || !connected} onClick={test}>Send a test</Button>
          </div>
        </div>
      </>}
      {!disconnecting && <ErrorMessage>{error}</ErrorMessage>}
    </>}
    {!adjustable && !adding && error ? <ErrorMessage>{error}</ErrorMessage> : null}
    <ConfirmDialog open={disconnecting} onClose={() => setDisconnecting(false)} onConfirm={disconnect} pending={!!pending} error={error} title={`Disconnect ${name}?`} description={`This project stops posting to ${name}. You can connect it again anytime.`} confirmLabel="Disconnect" />
  </IntegrationCard>;
}
