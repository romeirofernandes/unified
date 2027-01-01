import { useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { useTheme } from "next-themes";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowUp01Icon } from "@hugeicons/core-free-icons";
import Brand from "@/components/shared/Brand";
import { Button } from "@/components/ui/button";
import { apiRequest } from "@/lib/api";
import { visitorId } from "@/lib/visitor";
import FormFont from "../../../shared/FormFont";
import { previewThemeStyle } from "../../../shared/form-theme.mjs";

const date = new Intl.DateTimeFormat(undefined, { month: "long", day: "numeric", year: "numeric" });
const groups = [["in_progress", "Working on it"], ["planned", "Planned"], ["shipped", "Shipped"]];
const focus = "outline-none focus-visible:ring-2 focus-visible:ring-[var(--uf-accent)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--uf-background)]";

function Vote({ slug, item, onChange }) {
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);
  async function toggle() {
    if (busy.current) return;
    busy.current = true; setFailed(false);
    const before = { votes: item.votes, voted: item.voted };
    onChange({ voted: !item.voted, votes: Math.max(0, item.votes + (item.voted ? -1 : 1)) });
    try { onChange(await apiRequest(`/public/${slug}/items/${item.id}/vote`, { anonymous: true, method: "POST", headers: { "X-Voter": visitorId() }, body: { voted: !before.voted } })); }
    catch { onChange(before); setFailed(true); }
    finally { busy.current = false; }
  }
  if (item.state === "shipped") return <p className="w-14 shrink-0 text-center text-sm tabular-nums text-[var(--uf-muted)]">{item.votes}<span className="block text-xs">{item.votes === 1 ? "vote" : "votes"}</span></p>;
  return <div className="w-14 shrink-0 text-center">
    <button type="button" aria-pressed={item.voted} aria-label={`Vote for ${item.title}, ${item.votes} ${item.votes === 1 ? "vote" : "votes"}`} onClick={toggle} className={`flex w-full flex-col items-center gap-0.5 rounded-lg border py-2 text-sm font-medium tabular-nums transition-[background-color,border-color,scale] duration-150 active:scale-[0.96] motion-reduce:transition-none ${focus} ${item.voted ? "border-[var(--uf-accent)] bg-[var(--uf-accent)] text-[var(--uf-accentText)]" : "border-[var(--uf-border)] hover:border-[var(--uf-muted)]"}`}>
      <HugeiconsIcon icon={ArrowUp01Icon} size={16} strokeWidth={2} aria-hidden="true" />{item.votes}
    </button>
    {failed && <p role="alert" className="mt-1 text-xs">Try again</p>}
  </div>;
}

function Changelog({ entries }) {
  if (!entries.length) return <p className="py-10 text-[15px] text-[var(--uf-muted)]">Nothing to show yet. Updates land here as soon as they ship.</p>;
  return <ol className="divide-y divide-[var(--uf-border)]">{entries.map((entry) => <li key={entry.id} className="grid gap-x-8 gap-y-2 py-9 first:pt-0 sm:grid-cols-[120px_minmax(0,1fr)]">
    <time dateTime={entry.publishedAt} className="text-[13px] leading-7 text-[var(--uf-muted)]">{date.format(new Date(entry.publishedAt))}</time>
    <article className="min-w-0 space-y-4">
      <h2 className="text-lg leading-7 font-semibold tracking-[-0.015em] text-balance break-words">{entry.title}</h2>
      {entry.body && <p className="whitespace-pre-wrap break-words text-[15px] leading-7">{entry.body}</p>}
      {entry.quotes.length > 0 && <div className="space-y-3 rounded-xl border border-[var(--uf-border)] bg-[var(--uf-surface)] p-5">
        <p className="text-[13px] leading-5 text-[var(--uf-muted)]">Because {entry.quotes.length === 1 ? "someone" : "people"} told us</p>
        {entry.quotes.map((quote, index) => <blockquote key={index} className="break-words text-[15px] leading-7">“{quote}”</blockquote>)}
      </div>}
    </article>
  </li>)}</ol>;
}

function Board({ slug, items, onVote }) {
  if (!items.length) return <p className="py-10 text-[15px] text-[var(--uf-muted)]">Nothing is planned in public right now.</p>;
  return <div className="space-y-10">{groups.map(([state, label]) => {
    const list = items.filter((item) => item.state === state);
    return list.length > 0 && <section key={state} aria-label={label} className="space-y-3">
      <h2 className="text-[13px] leading-5 text-[var(--uf-muted)]">{label}</h2>
      <ul className="divide-y divide-[var(--uf-border)] rounded-xl border border-[var(--uf-border)] bg-[var(--uf-surface)]">{list.map((item) => <li key={item.id} className="flex items-center gap-5 p-4">
        <Vote slug={slug} item={item} onChange={(change) => onVote(item.id, change)} />
        <div className="min-w-0 flex-1"><h3 className="break-words text-[15px] leading-6 font-medium">{item.title}</h3>{item.description && <p className="mt-0.5 break-words text-sm leading-6 text-[var(--uf-muted)]">{item.description}</p>}</div>
      </li>)}</ul>
    </section>;
  })}</div>;
}

export default function PublicPage() {
  const { slug } = useParams();
  const [params] = useSearchParams();
  const { resolvedTheme } = useTheme();
  const [page, setPage] = useState(null);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    setError(null); setPage(null);
    apiRequest(`/public/${encodeURIComponent(slug)}`, { anonymous: true, cache: "no-store", headers: { "X-Voter": visitorId() } }).then((data) => { if (!current) return; setPage(data); document.title = data.name; }, (reason) => { if (current) setError(reason); });
    return () => { current = false; };
  }, [slug, attempt]);

  if (!page) return <main className="hatch flex min-h-svh flex-col items-center justify-center gap-6 px-5 text-center text-foreground">
    {error ? <><Brand /><div><h1 className="text-xl">{error.status === 404 ? "There’s no page here" : "This page didn’t load"}</h1><p className="mt-2 text-sm text-muted-foreground">{error.status === 404 ? "Check the address, or ask the team who shared it." : error.message}</p></div>{error.status !== 404 && <Button variant="secondary" onClick={() => setAttempt((value) => value + 1)}>Try again</Button>}</>
      : <div role="status" aria-label="Loading page" className="loading-hold w-full max-w-2xl"><div className="shimmer-block h-96 rounded-2xl" /></div>}
  </main>;

  const tabs = [page.changelog && ["new", "What’s new"], page.board && ["planned", "Planned"]].filter(Boolean);
  const tab = tabs.some(([value]) => value === params.get("tab")) ? params.get("tab") : tabs[0]?.[0];
  const vote = (id, change) => setPage((previous) => ({ ...previous, board: previous.board.map((item) => item.id === id ? { ...item, ...change } : item) }));
  return <main style={previewThemeStyle(page.appearance, resolvedTheme === "dark" ? "dark" : "light")} className="min-h-svh bg-[var(--uf-background)] px-5 py-12 text-[var(--uf-text)] sm:py-20">
    <FormFont appearance={page.appearance} />
    <div className="mx-auto max-w-2xl [&_:is(h1,h2,h3)]:[font-family:var(--uf-font)]" style={{ fontFamily: "var(--uf-font)" }}>
      <header className="space-y-2"><h1 className="text-3xl leading-10 font-semibold tracking-[-0.025em] text-balance break-words">{page.name}</h1>{page.tagline && <p className="text-base leading-7 text-pretty text-[var(--uf-muted)]">{page.tagline}</p>}</header>
      {tabs.length > 1 ? <nav aria-label="Sections" className="mt-8 mb-10 flex gap-6 border-b border-[var(--uf-border)]">{tabs.map(([value, label]) => <Link key={value} to={`?tab=${value}`} replace aria-current={tab === value ? "page" : undefined} className={`-mb-px border-b-2 py-3 text-sm font-medium transition-colors ${focus} ${tab === value ? "border-[var(--uf-accent)]" : "border-transparent text-[var(--uf-muted)] hover:text-[var(--uf-text)]"}`}>{label}</Link>)}</nav> : <div className="mt-8 mb-10 border-b border-[var(--uf-border)]" />}
      {tab === "new" && <Changelog entries={page.changelog} />}
      {tab === "planned" && <Board slug={slug} items={page.board} onVote={vote} />}
      {!tab && <p className="text-[15px] text-[var(--uf-muted)]">There’s nothing to show yet.</p>}
    </div>
  </main>;
}
