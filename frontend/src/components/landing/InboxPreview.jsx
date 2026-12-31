import { useCallback, useEffect, useRef, useState } from "react";
import { useInView, useReducedMotion } from "motion/react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon, Clock01Icon, FolderLibraryIcon, GitPullRequestIcon, InboxIcon, Plug01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import BrandMark from "@/components/shared/BrandMark";
import { cn } from "@/lib/utils";
import Cursor from "./Cursor";
import PlayToggle from "./PlayToggle";
import { reports } from "./story";
import { tactileButtonBase, tactilePrimaryButton, tactileSecondaryButton } from "./buttonStyles";

const nav = [[InboxIcon, "Inbox"], [FolderLibraryIcon, "Projects"], [GitPullRequestIcon, "Pull requests"], [Plug01Icon, "Integrations"]];
const outcomeIcons = { Fixed: Tick02Icon, Planned: Clock01Icon, Declined: Cancel01Icon };

// What happens to each report, in order, and how long it stays on screen.
const beats = [["read", 1500], ["reach", 750], ["press", 200], ["write", 2300], ["reachSave", 650], ["pressSave", 200], ["saved", 1300]];
const LAST = reports.length * beats.length;

function Typed({ text, phase, playing }) {
  const [count, setCount] = useState(phase === "write" ? 0 : text.length);
  useEffect(() => {
    if (phase !== "write") {
      setCount(text.length);
      return;
    }
    if (!playing) return;
    const timer = setInterval(() => setCount((value) => Math.min(value + 1, text.length)), 1700 / text.length);
    return () => clearInterval(timer);
  }, [text, phase, playing]);
  return (
    <>
      {text.slice(0, count)}
      <span className={cn("ml-px inline-block h-[1.1em] w-px translate-y-[0.2em] bg-ring", count === text.length && "opacity-0")} />
      <span className="opacity-0">{text.slice(count)}</span>
    </>
  );
}

export default function InboxPreview() {
  const reduce = useReducedMotion();
  const root = useRef(null);
  const targets = useRef({});
  const inView = useInView(root, { amount: 0.3 });
  const [playing, setPlaying] = useState(true);
  const [beat, setBeat] = useState(0);
  const [point, setPoint] = useState(null);

  const at = reduce ? 3 : beat;
  const done = at >= LAST;
  const index = done ? reports.length - 1 : Math.floor(at / beats.length);
  const phase = done ? "saved" : beats[at % beats.length][0];
  const report = reports[index];
  const chosen = !["read", "reach"].includes(phase);
  const writing = chosen && phase !== "press";
  const saved = phase === "saved";
  const answered = (i) => i < index || (i === index && saved);

  useEffect(() => {
    if (reduce || !playing || !inView) return;
    const wait = done ? 2600 : beats[beat % beats.length][1];
    const timer = setTimeout(() => setBeat((value) => (value >= LAST ? 0 : value + 1)), wait);
    return () => clearTimeout(timer);
  }, [beat, done, playing, inView, reduce]);

  const aim = phase.toLowerCase().includes("save") && !saved ? "save" : phase === "read" || saved ? null : report.outcome;
  const place = useCallback(() => {
    const target = targets.current[aim];
    if (!target || !root.current) return;
    const box = target.getBoundingClientRect();
    const frame = root.current.getBoundingClientRect();
    setPoint({ x: box.left - frame.left + box.width * 0.62, y: box.top - frame.top + box.height * 0.6 });
  }, [aim]);
  useEffect(() => {
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [place]);

  const pressed = (name) => (phase === "press" && name === report.outcome) || (phase === "pressSave" && name === "save");

  return (
    <div className="relative">
      <div ref={root} role="img" aria-label="The unified inbox. Three reports come in, and each one is answered as fixed, planned or declined, with a reason." className="relative overflow-hidden rounded-xl bg-card text-left shadow-(--shadow-panel)">
        <div aria-hidden="true" className="grid min-h-[400px] select-none md:grid-cols-[250px_minmax(0,1fr)] lg:grid-cols-[172px_260px_minmax(0,1fr)]">
          <div className="hidden border-r border-border bg-sidebar p-3 lg:block">
            <div className="flex items-center gap-2 px-1.5 pb-4 pt-1 font-heading text-[15px] font-semibold tracking-[-0.03em]"><BrandMark className="size-6" />unified</div>
            {nav.map(([icon, label], i) => (
              <div key={label} className={cn("flex h-8 items-center gap-2 rounded-md px-2 text-[13px] font-medium", i ? "text-muted-foreground" : "bg-popover text-foreground shadow-(--shadow-control)")}>
                <HugeiconsIcon icon={icon} size={15} strokeWidth={1.8} />{label}
              </div>
            ))}
          </div>
          <div className="hidden border-r border-border p-2 md:block">
            <p className="px-2.5 pb-3 pt-2 font-heading text-[15px] font-semibold tracking-[-0.02em]">Inbox <span className="font-medium tabular-nums text-muted-foreground">{reports.filter((_, i) => !answered(i)).length}</span></p>
            {reports.map((item, i) => (
              <div key={item.id} className={cn("mt-0.5 rounded-lg px-2.5 py-2.5 transition-[background-color,opacity] duration-200", i === index && !done && "bg-accent")}>
                <p className={cn("truncate text-[13px] leading-5", answered(i) && "text-muted-foreground")}>{item.message}</p>
                <p className="mt-0.5 flex items-center gap-1 text-xs leading-4 text-muted-foreground">
                  {answered(i) && <HugeiconsIcon icon={outcomeIcons[item.outcome]} size={13} strokeWidth={2} />}
                  {answered(i) ? item.outcome : `${item.name}, ${item.when}`}
                </p>
              </div>
            ))}
          </div>
          <div className="flex flex-col p-5 sm:p-7">
            <p className="text-xs text-muted-foreground">{report.name}, {report.when}</p>
            <p key={report.id} className="mt-2 max-w-[34ch] animate-in fade-in text-balance font-heading text-xl leading-[1.35] font-semibold tracking-[-0.022em] duration-200">{report.message}</p>
            <div className="mt-6 flex flex-wrap gap-2">
              {["Fixed", "Planned", "Declined"].map((name) => (
                <span key={name} ref={(node) => { targets.current[name] = node; }} className={cn(tactileButtonBase, tactileSecondaryButton, "h-8 rounded-md px-2.5 text-[13px] hover:bg-popover", chosen && report.outcome === name && "bg-accent text-accent-foreground shadow-[0_0_0_1px_var(--ring)] hover:bg-accent dark:hover:bg-accent", pressed(name) && "scale-[0.96]")}>
                  <HugeiconsIcon icon={outcomeIcons[name]} size={14} strokeWidth={2} />{name}
                </span>
              ))}
            </div>
            <div className={cn("mt-4 min-h-[76px] max-w-[440px] rounded-lg px-3 py-2.5 text-[13px] leading-5 shadow-[0_0_0_1px_var(--input)] transition-opacity duration-200", !writing && "text-muted-foreground")}>
              {writing ? <Typed key={report.id} text={report.reply} phase={reduce ? "saved" : phase} playing={playing} /> : "Say what you decided, and why"}
            </div>
            <div className="mt-auto flex items-center gap-3 pt-6">
              <span ref={(node) => { targets.current.save = node; }} className={cn(tactileButtonBase, tactilePrimaryButton, "h-9 px-3.5 text-[13px]", !chosen && "opacity-50", pressed("save") && "scale-[0.96]")}>Close report</span>
              <span className={cn("inline-flex items-center gap-1.5 text-[13px] text-muted-foreground transition-opacity duration-200", saved ? "opacity-100" : "opacity-0")}>
                <HugeiconsIcon icon={Tick02Icon} size={15} strokeWidth={2} className="text-ring" />Answered
              </span>
            </div>
          </div>
        </div>
        {!reduce && (
          <span aria-hidden="true" className={cn("pointer-events-none absolute left-0 top-0 transition-[transform,opacity] duration-600 ease-[cubic-bezier(0.65,0,0.35,1)]", point && !saved && phase !== "read" ? "opacity-100" : "opacity-0")} style={{ transform: point ? `translate(${point.x}px, ${point.y}px)` : "translate(60%, 200px)" }}>
            <Cursor className="size-5 text-foreground" />
          </span>
        )}
      </div>
      {!reduce && <div className="absolute right-3 top-3 text-muted-foreground"><PlayToggle playing={playing} onToggle={() => setPlaying((value) => !value)} /></div>}
    </div>
  );
}
