const labels = { queued: "Queued", repairing: "Repairing", pushed: "Pushed", stopped: "Stopped" };

export default function RepairAttempts({ repairs = [], repository }) {
  if (!repairs.length) return null;
  return <section aria-labelledby="repair-attempts" className="border-t border-border p-5 sm:px-6">
    <h3 id="repair-attempts" className="text-base">Repair attempts</h3>
    <ol className="mt-3 divide-y divide-border">
      {repairs.map((repair) => <li key={repair.attempt} className="space-y-1.5 py-4 text-sm leading-6 first:pt-0 last:pb-0">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <p className="font-medium tabular-nums">Attempt {repair.attempt}</p>
          <p className={`text-xs ${repair.status === "stopped" ? "text-destructive" : "text-muted-foreground"}`}>{labels[repair.status] || repair.status}</p>
        </div>
        {repair.failedChecks?.length > 0 && <p className="break-words">Failed: {repair.failedChecks.join(", ")}</p>}
        {repair.reason && <p className="max-w-2xl whitespace-pre-wrap break-words text-muted-foreground">{repair.reason}</p>}
        {repair.commitSha && repository && <a className="inline-block rounded-sm font-mono text-xs underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring" href={`https://github.com/${repository}/commit/${repair.commitSha}`} target="_blank" rel="noreferrer" aria-label={`View commit ${repair.commitSha.slice(0, 7)} on GitHub`}>{repair.commitSha.slice(0, 7)}</a>}
      </li>)}
    </ol>
  </section>;
}
