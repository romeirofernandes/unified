import { useState } from "react";
import { toast } from "sonner";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import FormField from "@/components/shared/FormField";
import { ErrorMessage } from "@/components/shared/PageState";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/motion/checkbox";
import { InputCopy } from "@/components/ui/input-copy";
import { apiRequest } from "@/lib/api";
import { SettingsGroup } from "@/components/settings/SettingsGroup";
import { integrations } from "./catalog";
import MessagePreview from "./MessagePreview";
import { IntegrationDetail, useAction, when } from "./parts";

const events = { "feedback.created": "New feedback arrives", "feedback.answered": "Someone answers it", "feedback.reopened": "It’s opened again", "feedback.confirmed": "The reporter says it’s fixed" };

export default function WebhookDetail({ project, settings, uid, onSaved }) {
  const saved = settings.webhook || {};
  const hook = { ...saved, events: saved.events?.length ? saved.events : Object.keys(events) };
  const connected = !!settings.webhookConnected;
  const path = `/integrations/${project._id}/webhook`;
  const { pending, error, setError, run } = useAction();
  const [adding, setAdding] = useState(false);
  const [url, setUrl] = useState("");
  const [secret, setSecret] = useState("");
  const [confirming, setConfirming] = useState("");
  const save = (change) => run("save", async () => {
    const { webhookSecret, ...next } = await apiRequest(path, { uid, method: "PUT", body: { enabled: hook.enabled, events: hook.events, ...change } });
    if (webhookSecret) setSecret(webhookSecret);
    onSaved(next);
  });
  const connect = async (event) => { event.preventDefault(); if (await save({ url: url.trim(), enabled: true })) { setUrl(""); setAdding(false); } };
  const test = () => run("test", async () => toast.success((await apiRequest(`${path}/test`, { uid, method: "POST", signal: AbortSignal.timeout(30000) })).message));
  const confirm = async () => {
    const done = confirming === "disconnect"
      ? await save({ enabled: false, disconnect: true })
      : await run("secret", async () => setSecret((await apiRequest(`${path}/secret`, { uid, method: "POST" })).webhookSecret));
    if (!done) return;
    if (confirming === "disconnect") setSecret("");
    setConfirming("");
  };
  return <><IntegrationDetail icon={integrations.webhook.icon} title="Webhook" error={hook.error && `The last delivery didn’t go through (${hook.error}).`}
    description={connected ? `Sends signed events to ${hook.host}.` : "Sends a signed event to your own server the moment something happens."}
    action={connected ? <Button variant="secondary" loading={pending === "test"} disabled={!!pending} onClick={test}>Send a test</Button> : !adding && <Button onClick={() => setAdding(true)}>Add a webhook</Button>}
    preview={<MessagePreview channel="webhook" project={project} />}>
    {(connected || adding) && <>
      {adding && !connected && <form onSubmit={connect} className="space-y-4 rounded-xl border border-border p-5">
        <FormField label="Address" type="url" required autoComplete="off" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://example.com/hooks/feedback" />
        <div className="flex gap-2"><Button type="submit" loading={pending === "save"} disabled={!url.trim()}>Connect</Button><Button variant="ghost" disabled={!!pending} onClick={() => { setAdding(false); setError(""); }}>Cancel</Button></div>
      </form>}
      {secret && <div className="space-y-2 rounded-xl border border-border bg-background p-4"><InputCopy label="Signing secret" value={secret} /><p className="text-[13px] leading-5 text-muted-foreground">Copy it now, it won’t be shown again. Use it to check that a request came from us.</p></div>}
      {!confirming && <ErrorMessage>{error}</ErrorMessage>}
      {connected && <>
        <SettingsGroup title="Delivery">
          <div className="px-5 py-4"><Checkbox label="Send events" checked={hook.enabled} disabled={!!pending} onCheckedChange={(enabled) => save({ enabled })} /></div>
          <fieldset className="grid gap-3 px-5 py-4"><legend className="sr-only">When to send</legend><p aria-hidden="true" className="text-sm leading-6 font-medium">When</p>{Object.entries(events).map(([value, label]) => {
            const on = hook.events.includes(value);
            return <Checkbox key={value} label={label} checked={on} disabled={!!pending || (on && hook.events.length === 1)} onCheckedChange={(next) => save({ events: next ? [...hook.events, value] : hook.events.filter((item) => item !== value) })} />;
          })}</fieldset>
          <p className="px-5 py-3 text-[13px] leading-5 text-muted-foreground">{hook.lastDeliveredAt ? `Last delivered ${when(hook.lastDeliveredAt)}.` : "Nothing delivered yet."}</p>
        </SettingsGroup>
        <div className="-ms-3 flex flex-wrap"><Button variant="ghost" disabled={!!pending} onClick={() => { setError(""); setConfirming("secret"); }}>New secret</Button><Button variant="ghost" disabled={!!pending} onClick={() => { setError(""); setConfirming("disconnect"); }}>Disconnect</Button></div>
      </>}
    </>}
  </IntegrationDetail>
    <ConfirmDialog open={!!confirming} onClose={() => setConfirming("")} onConfirm={confirm} pending={!!pending} error={error}
      title={confirming === "secret" ? "Make a new secret?" : "Disconnect the webhook?"}
      description={confirming === "secret" ? "The old secret stops working straight away, so update the other side right after." : "Events stop and anything still waiting to be sent is dropped."}
      confirmLabel={confirming === "secret" ? "Make new secret" : "Disconnect"} />
  </>;
}
