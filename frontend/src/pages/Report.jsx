import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useTheme } from "next-themes";
import Brand from "@/components/shared/Brand";
import { Button } from "@/components/ui/button";
import { apiRequest } from "@/lib/api";
import { dayFormat } from "@/lib/duration";
import FormFont from "../../../shared/FormFont";
import { previewThemeStyle } from "../../../shared/form-theme.mjs";

const date = new Intl.DateTimeFormat(undefined, { month: "long", day: "numeric", year: "numeric" });
const events = { planned: "Planned", fixed: "Fixed", declined: "Declined", reopened: "Opened again", confirmed: "You said it’s fixed", denied: "You said it isn’t fixed" };
const focus = "outline-none focus-visible:ring-2 focus-visible:ring-[var(--uf-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--uf-surface)]";

function headline({ status, verdict, project }) {
  if (status === "received" && verdict?.answer === "no") return ["Back with the team", `${project.name} knows it isn’t fixed yet.`];
  return {
    received: ["We’ve got your feedback", "Nobody has answered yet. This page changes as soon as they do."],
    planned: ["It’s planned", ""],
    fixed: ["It’s fixed", ""],
    declined: ["Not planned", ""],
  }[status];
}

function Verdict({ token, initial, onSaved }) {
  const [answer, setAnswer] = useState(initial);
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function send(event) {
    event.preventDefault();
    if (pending || !answer) return;
    setPending(true); setError("");
    try { onSaved(await apiRequest(`/reports/${token}/verdict`, { anonymous: true, method: "POST", body: { fixed: answer === "yes", note: answer === "no" ? note.trim() : "" } })); }
    catch (error) { setError(error.message); setPending(false); }
  }
  return <form onSubmit={send} className="space-y-4 border-t border-[var(--uf-border)] pt-6">
    <fieldset className="space-y-3">
      <legend className="text-[15px] font-semibold">Did this fix it?</legend>
      <div className="grid grid-cols-2 gap-2">{[["yes", "Yes, it works"], ["no", "No, still broken"]].map(([value, label]) => <button key={value} type="button" aria-pressed={answer === value} onClick={() => setAnswer(value)} className={`h-11 rounded-lg border px-3 text-sm font-medium transition-colors ${focus} ${answer === value ? "border-[var(--uf-accent)] shadow-[inset_0_0_0_1px_var(--uf-accent)]" : "border-[var(--uf-border)] hover:border-[var(--uf-muted)]"}`}>{label}</button>)}</div>
    </fieldset>
    {answer === "no" && <label className="grid gap-2 text-sm"><span>What’s still wrong? <span className="text-[var(--uf-muted)]">(optional)</span></span><textarea rows={3} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} className={`block w-full rounded-lg border border-[var(--uf-border)] bg-[var(--uf-background)] px-3 py-2 text-base leading-6 sm:text-sm ${focus}`} /></label>}
    {error && <p role="alert" className="text-sm">{error}</p>}
    {answer && <button type="submit" disabled={pending} className={`h-11 w-full rounded-lg bg-[var(--uf-accent)] px-4 text-sm font-medium text-[var(--uf-accentText)] transition-opacity disabled:opacity-60 ${focus}`}>{pending ? "Sending…" : "Send answer"}</button>}
  </form>;
}

export default function Report() {
  const { token } = useParams();
  const [params] = useSearchParams();
  const { resolvedTheme } = useTheme();
  const [report, setReport] = useState(null);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    setError(null);
    apiRequest(`/reports/${token}`, { anonymous: true }).then((data) => { if (current) setReport(data); }, (reason) => { if (current) setError(reason); });
    return () => { current = false; };
  }, [token, attempt]);

  if (!report) return <main className="hatch flex min-h-svh flex-col items-center justify-center gap-6 px-5 text-center text-foreground">
    {error ? <><Brand /><div><h1 className="text-xl">{error.status === 404 ? "We couldn’t find that report" : "This page didn’t load"}</h1><p className="mt-2 text-sm text-muted-foreground">{error.status === 404 ? "Check the link in your email. The team may also have deleted it." : error.message}</p></div>{error.status !== 404 && <Button variant="secondary" onClick={() => setAttempt((value) => value + 1)}>Try again</Button>}</>
      : <div role="status" aria-label="Loading your report" className="loading-hold w-full max-w-lg"><div className="shimmer-block h-80 rounded-2xl" /></div>}
  </main>;

  const [title, fallback] = headline(report);
  const preset = ["yes", "no"].includes(params.get("answer")) ? params.get("answer") : "";
  const timeline = [{ event: "sent", at: report.submittedAt }, ...report.history];
  return <main style={previewThemeStyle(report.project.appearance, resolvedTheme === "dark" ? "dark" : "light")} className="min-h-svh bg-[var(--uf-background)] px-4 py-10 text-[var(--uf-text)] sm:py-20">
    <FormFont appearance={report.project.appearance} />
    <div className="mx-auto max-w-lg space-y-6">
      <p className="px-1 text-sm font-medium">{report.project.name}</p>
      <article className="space-y-6 rounded-2xl border border-[var(--uf-border)] bg-[var(--uf-surface)] p-6 sm:p-8">
        <header className="space-y-2" aria-live="polite">
          <h1 className="text-2xl leading-8 font-semibold tracking-[-0.02em] text-balance" style={{ fontFamily: "var(--uf-font)" }}>{title}</h1>
          {(report.note || fallback) && <p className="whitespace-pre-wrap break-words text-[15px] leading-7">{report.note || fallback}</p>}
          {report.status === "planned" && report.dueAt && <p className="text-sm text-[var(--uf-muted)]">Expected by {dayFormat.format(new Date(report.dueAt))}</p>}
          {report.verdict?.answer === "yes" && <p className="text-sm text-[var(--uf-muted)]">Thanks for checking. You said it works.</p>}
        </header>
        {report.message && <div className="border-t border-[var(--uf-border)] pt-6"><p className="text-xs text-[var(--uf-muted)]">You wrote</p><blockquote className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-6">{report.message}</blockquote></div>}
        {report.canVerify && <Verdict token={token} initial={preset} onSaved={setReport} />}
        <ol aria-label="What happened" className="space-y-3 border-t border-[var(--uf-border)] pt-6">{timeline.map(({ event, at }, index) => <li key={index} className="flex items-baseline justify-between gap-4 text-sm"><span>{event === "sent" ? "You sent this" : events[event]}</span><time dateTime={at} className="shrink-0 text-xs tabular-nums text-[var(--uf-muted)]">{date.format(new Date(at))}</time></li>)}</ol>
      </article>
      <p className="px-1 text-xs leading-5 text-[var(--uf-muted)]">This link is yours. Anyone you share it with can see this page. <Link to="/privacy" className={`rounded-sm underline underline-offset-4 ${focus}`}>Privacy</Link></p>
    </div>
  </main>;
}
