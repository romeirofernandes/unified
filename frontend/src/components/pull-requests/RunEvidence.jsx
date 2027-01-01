import { HugeiconsIcon } from "@hugeicons/react";
import { CheckmarkCircle02Icon, CircleIcon } from "@hugeicons/core-free-icons";

const date = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
const link = "rounded-sm underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring";

function Step({ done, href, children }) {
  return <li className="flex items-center gap-2 text-sm leading-6"><HugeiconsIcon icon={done ? CheckmarkCircle02Icon : CircleIcon} size={16} strokeWidth={1.6} aria-hidden="true" className={`shrink-0 ${done ? "text-success" : "text-muted-foreground"}`} /><span className={done ? "" : "text-muted-foreground"}>{href ? <a href={href} target="_blank" rel="noreferrer" className={link}>{children}</a> : children}</span></li>;
}

/** Why this fix should be believed: what people said, a test that caught it, and what they said after. */
export default function RunEvidence({ evidence }) {
  const { reports = [], test = {}, verdicts = {} } = evidence || {};
  const tested = ["checking_before", "failed_before", "passed_after"].includes(test.status);
  const asked = (verdicts.yes || 0) + (verdicts.no || 0) + (verdicts.waiting || 0);
  if (!reports.length && !tested && !test.reason && !asked) return null;
  return <section aria-label="Evidence" className="grid gap-x-10 gap-y-6 border-t border-border p-5 sm:px-6 lg:grid-cols-2">
    {reports.length > 0 && <div className="min-w-0 space-y-3"><h3 className="text-sm font-medium">What people reported</h3><ul className="space-y-3">{reports.slice(0, 3).map((report, index) => <li key={index} className="break-words text-sm leading-6">{report.text}<span className="ms-2 text-xs text-muted-foreground">{date.format(new Date(report.createdAt))}</span></li>)}</ul></div>}
    <div className="min-w-0 space-y-3"><h3 className="text-sm font-medium">Proof</h3>
      {tested ? <ul className="space-y-1.5"><Step done>Wrote a test for the problem</Step><Step done={test.status !== "checking_before"} href={test.beforeUrl}>The test failed before the fix</Step><Step done={test.status === "passed_after"} href={test.afterUrl}>The test passed after the fix</Step></ul>
        : <p className="text-sm leading-6 text-muted-foreground">{test.status === "writing" ? "Writing a test for the problem." : test.reason || "No test was written for this run. Review the change by hand."}</p>}
      {asked > 0 && <p className="text-sm leading-6">{verdicts.yes} confirmed it, {verdicts.no} said it’s still broken, {verdicts.waiting} haven’t replied.</p>}
    </div>
  </section>;
}
