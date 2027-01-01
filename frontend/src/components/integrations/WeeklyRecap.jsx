import { toast } from "sonner";
import { Calendar03Icon } from "@hugeicons/core-free-icons";
import { ErrorMessage } from "@/components/shared/PageState";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/motion/checkbox";
import { useApiResource } from "@/hooks/use-api-resource";
import { apiRequest } from "@/lib/api";
import { IntegrationCard, LabelledSelect, useAction, when } from "./parts";

const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const names = { email: "Email", slack: "Slack", discord: "Discord" };

function Figure({ value, label }) {
  return <div className="min-w-0 bg-card px-4 py-3"><dd className="text-xl leading-7 font-semibold tabular-nums">{value}</dd><dt className="text-[13px] leading-5 text-muted-foreground">{label}</dt></div>;
}

/** The week in four numbers, so nothing quietly stays unanswered. */
export default function WeeklyRecap({ project, settings, uid, onSaved }) {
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
  return <IntegrationCard icon={Calendar03Icon} title="Weekly recap" connected={recap.enabled} description="What came in, what you answered and who is still waiting." error={recap.error}
    action={recap.enabled && <Button variant="secondary" loading={pending === "test"} disabled={!!pending || !recap.channels.length} onClick={test}>Send a test</Button>}>
    {week && <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-4">
      <Figure value={week.received} label="came in" /><Figure value={answered} label="answered" /><Figure value={week.waiting} label="still waiting" /><Figure value={week.confirmed} label="confirmed fixed" />
    </dl>}
    {available.length === 0 ? <p className="text-sm leading-6 text-muted-foreground">Connect a channel below and the recap can go there every week.</p> : <>
      <Checkbox label="Send it every week" description={recap.enabled && recap.nextRunAt ? `Next one ${when(recap.nextRunAt)}.` : "These are the last seven days. It skips weeks where nothing happened."} checked={recap.enabled} disabled={!!pending} onCheckedChange={toggle} />
      {recap.enabled && <div className="grid items-start gap-5 sm:grid-cols-2">
        <LabelledSelect label="Day" value={String(recap.day)} disabled={!!pending} onChange={(day) => save({ day: Number(day) })} options={days.map((label, index) => ({ value: String(index), label }))} />
        <fieldset className="space-y-2.5"><legend className="mb-1.5 text-[13px] leading-5">Send to</legend>{available.map((channel) => {
          const on = recap.channels.includes(channel);
          return <Checkbox key={channel} label={names[channel]} checked={on} disabled={!!pending || (on && recap.channels.length === 1)} onCheckedChange={(next) => save({ channels: next ? [...recap.channels, channel] : recap.channels.filter((item) => item !== channel) })} />;
        })}</fieldset>
      </div>}
    </>}
    {error && <ErrorMessage>{error}</ErrorMessage>}
  </IntegrationCard>;
}
