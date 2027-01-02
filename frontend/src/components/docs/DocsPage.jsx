import { useEffect, useId, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import { AiChat02Icon, ArrowLeft02Icon, ArrowRight02Icon, CodeIcon, DashboardSquare01Icon, File01Icon, InboxIcon, KanbanIcon, Megaphone01Icon, Notification01Icon, PlugSocketIcon, SlidersHorizontalIcon, TerminalIcon, Wrench01Icon } from "@hugeicons/core-free-icons";
import CodeBlock from "@/components/shared/CodeBlock";
import CopyButton from "@/components/shared/CopyButton";
import PackageCommands from "@/components/shared/PackageCommands";
import PageHeader from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { documentationMarkdown, groups, steps } from "@/lib/documentation";

const icons = { "create-project": DashboardSquare01Icon, install: TerminalIcon, integrate: CodeIcon, "widget-options": SlidersHorizontalIcon, "custom-form": PlugSocketIcon, troubleshooting: Wrench01Icon, listen: AiChat02Icon, answers: InboxIcon, workbench: KanbanIcon, "public-page": Megaphone01Icon, notifications: Notification01Icon, "code-editor": File01Icon };
const titles = Object.fromEntries(steps.map((step) => [step.id, step.title]));

function Topics({ current }) {
  const id = useId();
  return <nav aria-label="Topics" className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-3">{groups.map((group, index) => <section key={group.title} aria-labelledby={`${id}-${index}`}>
    <h2 id={`${id}-${index}`} className="px-5 pt-4 pb-1.5 text-xs font-normal text-muted-foreground">{group.title}</h2>
    <ul>{group.ids.map((topic) => {
      const selected = topic === current;
      return <li key={topic}><Link to={{ hash: topic }} replace aria-current={selected ? "page" : undefined} className={`flex h-10 items-center gap-3 px-5 text-[13px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${selected ? "bg-active shadow-[inset_2px_0_0_var(--ring)]" : "hover:bg-hover"}`}>
        <HugeiconsIcon icon={icons[topic]} size={16} strokeWidth={1.6} aria-hidden="true" className={`shrink-0 ${selected ? "text-fluid-accent" : "text-muted-foreground"}`} /><span className="truncate">{titles[topic]}</span>
      </Link></li>;
    })}</ul>
  </section>)}</nav>;
}

function Options({ options }) {
  return <dl aria-label="Props" className="divide-y divide-border overflow-hidden rounded-xl border border-border">{options.map(({ name, values, text }) => <div key={name} className="grid gap-x-6 gap-y-1 px-4 py-3.5 @2xl:grid-cols-[140px_minmax(0,1fr)]">
    <dt className="font-mono text-[13px] leading-6">{name}</dt>
    <dd className="min-w-0 space-y-0.5"><p className="break-words font-mono text-xs leading-6 text-muted-foreground">{values}</p><p className="break-words text-sm leading-6">{text}</p></dd>
  </div>)}</dl>;
}

function Items({ items, ordered }) {
  const List = ordered ? "ol" : "ul";
  return <List className="divide-y divide-border border-y border-border">{items.map(({ title, text }, index) => <li key={title} className="grid gap-x-8 gap-y-1 py-4 @2xl:grid-cols-[200px_minmax(0,1fr)]">
    <p className="flex gap-3 text-sm leading-6 font-medium">{ordered && <span aria-hidden="true" className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-[color-mix(in_oklab,var(--fluid-accent)_14%,var(--card))] text-[11px] tabular-nums text-fluid-accent">{index + 1}</span>}{title}</p>
    <p className="min-w-0 break-words text-sm leading-6 text-pretty text-muted-foreground">{text}</p>
  </li>)}</List>;
}

function Turn({ step, back = false }) {
  if (!step) return <span />;
  return <Link to={{ hash: step.id }} replace className={`group min-w-0 rounded-md text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring ${back ? "" : "text-end"}`}>
    <span className="block text-xs leading-5 text-muted-foreground">{back ? "Before this" : "Up next"}</span>
    <span className="flex items-center gap-2 font-medium">{back && <HugeiconsIcon icon={ArrowLeft02Icon} size={16} strokeWidth={1.7} aria-hidden="true" className="shrink-0 transition-transform group-hover:-translate-x-0.5 motion-reduce:transition-none" />}<span className="truncate">{step.title}</span>{!back && <HugeiconsIcon icon={ArrowRight02Icon} size={16} strokeWidth={1.7} aria-hidden="true" className="shrink-0 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />}</span>
  </Link>;
}

/** One topic at a time. The address keeps the topic, so any of them can be linked to. */
export default function DocsPage() {
  const { hash } = useLocation();
  const navigate = useNavigate();
  const scroller = useRef(null);
  const index = Math.max(0, steps.findIndex((step) => `#${step.id}` === hash));
  const step = steps[index];
  useEffect(() => { if (scroller.current) scroller.current.scrollTop = 0; }, [step.id]);
  return <>
    <PageHeader title="Documentation" description="How to set it up, and what you can do once it’s running." action={<CopyButton value={documentationMarkdown} label="the docs" showLabel />} />
    <div className="flex min-h-0 flex-1 overflow-hidden rounded-xl border border-border bg-card">
      <div className="hidden w-[280px] shrink-0 flex-col border-e border-border lg:flex"><Topics current={step.id} /></div>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="shrink-0 border-b border-border p-3 lg:hidden">
          <Select value={step.id} onValueChange={(id) => navigate({ hash: id }, { replace: true })}>
            <SelectTrigger aria-label="Topic" className="h-10 w-full rounded-lg bg-card" />
            <SelectContent>{steps.map(({ id, title }) => <SelectItem key={id} value={id}>{title}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div ref={scroller} tabIndex={0} role="region" aria-label={step.title} className="@container min-h-0 flex-1 overflow-y-auto overscroll-contain outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
          <article key={step.id} className="max-w-4xl space-y-8 px-5 py-6 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200 lg:px-8 lg:py-8">
            <header className="flex items-start gap-4">
              <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-lg border border-border bg-background max-sm:hidden"><HugeiconsIcon icon={icons[step.id]} size={22} strokeWidth={1.5} className="text-fluid-accent" /></span>
              <div className="min-w-0"><h2 className="font-heading text-2xl leading-8 font-semibold tracking-[-0.022em] text-balance">{step.title}</h2><p className="mt-1 max-w-2xl text-sm leading-6 text-pretty text-muted-foreground">{step.description}</p></div>
            </header>
            {step.id === "install" && <PackageCommands automatic />}
            {step.id === "integrate" && <PackageCommands />}
            {step.code && <CodeBlock code={step.code} label={step.label} />}
            {step.options && <Options options={step.options} />}
            <Items items={step.items} ordered={step.ordered} />
            {step.action && <Button variant="secondary" asChild><Link to="/dashboard">Open your workspace</Link></Button>}
            <nav aria-label="Next topic" className="grid grid-cols-2 items-start justify-between gap-6 pt-2 [&>:last-child]:justify-self-end"><Turn step={steps[index - 1]} back /><Turn step={steps[index + 1]} /></nav>
          </article>
        </div>
      </div>
    </div>
  </>;
}
