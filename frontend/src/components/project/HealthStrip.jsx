import { Link } from "react-router-dom";
import { useApiResource } from "@/hooks/use-api-resource";
import { useAuth } from "@/hooks/use-auth";
import { hoursText } from "@/lib/duration";

function Stat({ label, value, detail, to, alert }) {
  const content = <>
    <dt className="text-[13px] leading-5 text-muted-foreground">{label}</dt>
    <dd className="mt-1 text-xl leading-7 font-semibold tracking-[-0.02em] tabular-nums">{value}</dd>
    <dd className={`text-xs leading-5 ${alert ? "text-destructive" : "text-muted-foreground"}`}>{detail}</dd>
  </>;
  const box = "block bg-card px-5 py-4";
  return to
    ? <Link to={to} className={`${box} outline-none transition-colors hover:bg-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring`}>{content}</Link>
    : <div className={box}>{content}</div>;
}

/** How well this project keeps its side of the deal, in four numbers. */
export default function HealthStrip({ projectId }) {
  const { user } = useAuth();
  const { data, error } = useApiResource(`/insights/${projectId}/health`, user?.uid);
  if (error) return null;
  if (!data) return <div aria-hidden="true" className="h-[209px] rounded-xl border border-border bg-card lg:h-[106px]" />;
  const asked = data.confirmed + data.denied;
  const age = data.oldestWaitingAt && hoursText((Date.now() - new Date(data.oldestWaitingAt)) / 3600000).toLowerCase();
  return (
    <dl aria-label="Project health" className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border bg-border lg:grid-cols-4">
      <Stat label="Waiting for an answer" value={data.waiting} detail={data.waiting ? `Oldest has waited ${age}` : "Everyone has an answer"} to={`/dashboard/inbox?project=${projectId}`} />
      <Stat label="Typical time to answer" value={data.medianAnswerHours === null ? "No data" : hoursText(data.medianAnswerHours)} detail={`${data.answered30d} answered in 30 days`} />
      <Stat label="Fixes confirmed" value={asked ? `${data.confirmed} of ${asked}` : "None yet"} detail={data.awaitingVerdict ? `${data.awaitingVerdict} still to reply` : "By the people who reported them"} to={`/dashboard/answers?project=${projectId}&filter=confirmed`} />
      <Stat label="Overdue promises" value={data.overdue} detail={data.overdue ? "Planned dates have passed" : data.dueSoon ? `${data.dueSoon} due this week` : "Nothing due this week"} alert={data.overdue > 0} to={`/dashboard/answers?project=${projectId}&filter=overdue`} />
    </dl>
  );
}
