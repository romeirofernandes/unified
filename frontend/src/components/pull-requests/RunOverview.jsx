import { HugeiconsIcon } from "@hugeicons/react";
import { CancelCircleIcon, CheckmarkCircle02Icon, CircleIcon } from "@hugeicons/core-free-icons";
import { Spinner } from "@/components/ui/spinner";

const date = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
const link = "rounded-sm underline decoration-border underline-offset-4 outline-none transition-colors hover:decoration-current focus-visible:ring-2 focus-visible:ring-ring";
const passing = ["success", "neutral", "skipped"];

function Item({ state = "done", href, note, children }) {
  const [icon, color, word] = { done: [CheckmarkCircle02Icon, "text-success", "Done"], failed: [CancelCircleIcon, "text-destructive", "Failed"], waiting: [CircleIcon, "text-muted-foreground", "Waiting"] }[state];
  return <li className="flex gap-2.5 text-sm leading-6"><HugeiconsIcon icon={icon} size={16} strokeWidth={1.7} aria-hidden="true" className={`mt-1 shrink-0 ${color}`} /><span className="min-w-0"><span className="sr-only">{word}: </span><span className={`break-words ${state === "waiting" ? "text-muted-foreground" : ""}`}>{href ? <a href={href} target="_blank" rel="noreferrer" className={link}>{children}</a> : children}</span>{note && <span className="block break-words text-[13px] leading-5 text-muted-foreground">{note}</span>}</span></li>;
}

function Block({ title, children }) {
  return <section className="min-w-0 space-y-3"><h3 className="text-xs font-normal text-muted-foreground">{title}</h3>{children}</section>;
}

const marks = { complete: "done", failed: "failed" };
/** The steps it means to take. Each is ticked off as its code is written. */
function Plan({ run }) {
  const plan = run.assessment?.plan || [];
  const steps = run.steps?.length ? run.steps : plan.map((title) => ({ title, status: run.patch?.length ? "complete" : "waiting" }));
  if (!steps.length) return <p className="text-sm leading-6 text-muted-foreground">It writes one once it has read your code.</p>;
  return <ol className="space-y-2">{steps.map((step, index) => step.status === "working"
    ? <li key={index} className="flex gap-2.5 text-sm leading-6"><Spinner className="mt-1 shrink-0 text-fluid-accent" /><span className="min-w-0 break-words"><span className="sr-only">Working: </span>{step.title}</span></li>
    : <Item key={index} state={marks[step.status] || "waiting"}>{step.title}</Item>)}</ol>;
}

/** The problem on one side, and the reasons to believe the fix on the other. */
export default function RunOverview({ run }) {
  const { reports = [], test = {}, verdicts = {} } = run.evidence || {};
  const tested = ["checking_before", "failed_before", "passed_after"].includes(test.status);
  const asked = (verdicts.yes || 0) + (verdicts.no || 0) + (verdicts.waiting || 0);
  const commit = (sha) => sha && run.repository ? `https://github.com/${run.repository}/commit/${sha}` : undefined;
  const published = !!run.prUrl;
  const proof = tested || run.checks?.length > 0 || run.repairs?.length > 0;
  return <div className="grid gap-x-10 gap-y-8 @2xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
    <div className="min-w-0 space-y-8">
      <Block title={reports.length ? "What people said" : "The problem"}>
        {reports.length ? <ul className="space-y-4">{reports.slice(0, 3).map((report, index) => <li key={index}><blockquote className="break-words border-s-2 border-border ps-4 text-[15px] leading-6 text-pretty">{report.text}<footer className="mt-1 text-xs leading-4 text-muted-foreground">{date.format(new Date(report.createdAt))}</footer></blockquote></li>)}</ul>
          : <p className="break-words text-sm leading-6">{run.issue.description || run.issue.title}</p>}
      </Block>
      <Block title="What should happen"><p className="whitespace-pre-wrap break-words text-sm leading-6">{run.acceptance}</p></Block>
      {run.status !== "not_suitable" && <Block title="The plan"><Plan run={run} /></Block>}
    </div>
    <div className="min-w-0 space-y-8">
      <Block title="Proof it works">
        {proof && <ul className="space-y-2">
          {tested && <>
            <Item>Wrote a test for the problem</Item>
            <Item state={test.status === "checking_before" ? "waiting" : "done"} href={test.beforeUrl}>The test failed before the fix</Item>
            <Item state={test.status === "passed_after" ? "done" : "waiting"} href={test.afterUrl}>The test passed after the fix</Item>
          </>}
          {run.checks?.map((check, index) => <Item key={`check-${index}`} state={check.status !== "completed" ? "waiting" : passing.includes(check.conclusion) ? "done" : "failed"}><code className="font-mono text-[13px]">{check.name}</code> {check.status !== "completed" ? "is running" : passing.includes(check.conclusion) ? "passed" : "failed"}</Item>)}
          {run.repairs?.map((repair) => <Item key={`repair-${repair.attempt}`} state={repair.status === "stopped" ? "failed" : repair.status === "pushed" ? "done" : "waiting"} href={commit(repair.commitSha)} note={repair.reason}>{{ pushed: "Repaired", stopped: "Couldn’t repair", repairing: "Repairing", queued: "Will repair" }[repair.status]} {repair.failedChecks?.join(", ") || "a failing check"}</Item>)}
        </ul>}
        {!tested && <p className="text-sm leading-6 text-muted-foreground">{test.status === "writing" ? "Writing a test for the problem." : test.reason || (published ? "No test was written for this one, so read the change carefully." : "Test results and checks show up here once there’s a draft pull request.")}</p>}
      </Block>
      {asked > 0 && <Block title="After it shipped"><p className="text-sm leading-6">{verdicts.yes || 0} confirmed it, {verdicts.no || 0} said it’s still broken, {verdicts.waiting || 0} haven’t replied.</p></Block>}
      {run.status === "shipped" && run.notification?.total > (run.notification?.sent || 0) && <Block title="Emails"><p className="text-sm leading-6">{run.notification.sent || 0} of {run.notification.total} sent{run.notification.failed ? `, ${run.notification.failed} failed` : ""}.</p></Block>}
    </div>
  </div>;
}
