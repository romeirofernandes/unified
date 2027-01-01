import FallbackAvatar from "@/components/fallback-avatar";
import { Tooltip } from "@/components/ui/tooltip";
import IssueTags from "./IssueTags";

const dateFormat = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" });
export default function EvidenceResponse({ response }) {
  const { feedback, sender, answers, timestamp } = response;
  const primary = answers.find(answer => answer.type === "textarea" && answer.value !== "No answer")
    || answers.find(answer => answer.type === "text" && answer.value !== "No answer");
  // The sender is already in the header, and an unanswered question says nothing.
  const facts = answers.filter(answer => answer !== primary && answer.value !== "No answer" && !(answer.type === "email" && answer.value === sender));
  const date = timestamp ? new Date(timestamp) : null;
  return <article className="response-card min-w-0 rounded-xl border border-border bg-card p-4 sm:p-5" aria-label={`Response from ${sender}`}>
    <header className="mb-3 flex min-w-0 flex-wrap items-center gap-3">
      <FallbackAvatar name={sender === "Anonymous response" ? String(feedback._id) : sender.trim().toLowerCase()} size={28} />
      <h3 className="min-w-0 flex-1 break-words text-sm font-medium">{sender}</h3>
      {date ? <Tooltip content={date.toLocaleString()}><time dateTime={date.toISOString()} className="shrink-0 text-xs tabular-nums text-muted-foreground">{dateFormat.format(date)}</time></Tooltip> : <span className="shrink-0 text-xs text-muted-foreground">Date unavailable</span>}
    </header>
    {primary && <blockquote title={primary.label} className="max-w-3xl whitespace-pre-wrap break-words text-[15px] leading-7">{primary.value}</blockquote>}
    {(facts.length > 0 || feedback.issues?.length > 0) && <div className={`flex flex-wrap items-center gap-x-6 gap-y-3 ${primary ? "mt-4" : ""}`}>
      <IssueTags issues={feedback.issues} projectId={feedback.projectId} />
      {facts.length > 0 && <dl className="flex min-w-0 flex-wrap gap-x-6 gap-y-2 text-[13px] leading-5">
        {facts.map(answer => <div key={answer.id} className="flex min-w-0 flex-wrap gap-x-2"><dt className="text-muted-foreground">{answer.label}</dt><dd className="min-w-0 whitespace-pre-wrap break-words">{answer.value}</dd></div>)}
      </dl>}
    </div>}
    {!answers.length && <p className="text-sm text-muted-foreground">This response has no answers.</p>}
  </article>;
}
