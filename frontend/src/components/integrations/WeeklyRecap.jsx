import { toast } from "sonner";
import { ErrorMessage } from "@/components/shared/PageState";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/motion/checkbox";
import { useApiResource } from "@/hooks/use-api-resource";
import { apiRequest } from "@/lib/api";
import { SettingsGroup, SettingsRow } from "@/components/settings/SettingsGroup";
import { integrations } from "./catalog";
import { IntegrationDetail, LabelledSelect, useAction, when } from "./parts";

const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const names = { email: "Email", slack: "Slack", discord: "Discord" };

function Figure({ value, label }) {
  return <div className="min-w-0 bg-card px-4 py-3"><dd className="text-xl leading-7 font-semibold tabular-nums">{value}</dd><dt className="text-[13px] leading-5 text-muted-foreground">{label}</dt></div>;
}

/** The week in four numbers, so nothing quietly stays unanswered. */
export default function WeeklyRecap({ project, settings, uid, onSaved, onOpen }) {
  const recap = { enabled: false, day: 1, channels: [], ...settings.recap };
  const path = `/integrations/${project._id}/recap`;
  const { data: week } = useApiResource(`${path}/preview`, uid);
  const { pending, error, run } = useAction();
  const ready = { email: settings.emailReady, slack: settings.slackConnected, discord: settings.discordConnected };
  const available = Object.keys(names).filter((channel) => ready[channel] || (recap.enabled && recap.channels.includes(channel)));
  const save = (change) => run("save", async () => {
    const { enabled, day, channels } = { ...recap, ...change };
    onSaved(await apiRequest(path, { uid, method: "PUT", body: { enabled, day, channels } }));
  });
  const toggle = (enabled) => save({ enabled, channels: enabled ? [recap.channels.filter((channel) => ready[channel]), available.slice(0, 1)].find((list) => list.length) : recap.channels });
  const test = () => run("test", async () => toast.success((await apiRequest(`${path}/test`, { uid, method: "POST", signal: AbortSignal.timeout(60000) })).message));
  const answered = week ? week.answered.fixed + week.answered.planned + week.answered.declined : 0;
  const figures = week && <div className="space-y-3"><h3 className="text-sm font-medium text-muted-foreground">The last seven days</h3><dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border">
    <Figure value={week.received} label="came in" /><Figure value={answered} label="answered" /><Figure value={week.waiting} label="still waiting" /><Figure value={week.confirmed} label="confirmed fixed" />
  </dl></div>;
  return <IntegrationDetail icon={integrations.recap.icon} title="Weekly recap" description="What came in, what you answered and who is still waiting. It skips weeks where nothing happened." error={recap.error}
    action={recap.enabled && <Button variant="secondary" loading={pending === "test"} disabled={!!pending || !recap.channels.length} onClick={test}>Send a test</Button>} preview={figures}>
    <ErrorMessage>{error}</ErrorMessage>
    {available.length === 0 ? <div className="space-y-4 rounded-xl border border-border p-5"><p className="text-sm leading-6 text-pretty text-muted-foreground">The recap needs somewhere to go. Connect a channel first, then switch it on here.</p><Button variant="secondary" onClick={() => onOpen("slack")}>Choose a channel</Button></div>
      : <SettingsGroup title="Delivery">
        <div className="px-5 py-4"><Checkbox label="Send it every week" description={recap.enabled && recap.nextRunAt ? `Next one ${when(recap.nextRunAt)}.` : undefined} checked={recap.enabled} disabled={!!pending} onCheckedChange={toggle} /></div>
        {recap.enabled && <SettingsRow label="Day"><LabelledSelect hideLabel label="Day" className="w-full sm:w-48" value={String(recap.day)} disabled={!!pending} onChange={(day) => save({ day: Number(day) })} options={days.map((label, index) => ({ value: String(index), label }))} /></SettingsRow>}
        {recap.enabled && <fieldset className="grid gap-3 px-5 py-4"><legend className="sr-only">Send to</legend><p aria-hidden="true" className="text-sm leading-6 font-medium">Send to</p>{available.map((channel) => {
          const on = recap.channels.includes(channel);
          return <Checkbox key={channel} label={names[channel]} checked={on} disabled={!!pending || (on && recap.channels.length === 1)} onCheckedChange={(next) => save({ channels: next ? [...recap.channels, channel] : recap.channels.filter((item) => item !== channel) })} />;
        })}</fieldset>}
      </SettingsGroup>}
  </IntegrationDetail>;
}
