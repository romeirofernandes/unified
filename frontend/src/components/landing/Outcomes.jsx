import { useId, useState } from "react";
import { AnimatePresence, motion as Motion, useReducedMotion } from "motion/react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon, Clock01Icon, Mail01Icon, NoteIcon, Tick02Icon } from "@hugeicons/core-free-icons";
import { cn } from "@/lib/utils";
import Reveal from "./Reveal";
import { reports } from "./story";

const icons = { Fixed: Tick02Icon, Planned: Clock01Icon, Declined: Cancel01Icon };
const ease = [0.23, 1, 0.32, 1];

export default function Outcomes() {
  const id = useId();
  const reduce = useReducedMotion();
  const [selected, setSelected] = useState(2);
  const report = reports[selected];
  const emailed = report.outcome === "Fixed";

  function onKeyDown(event) {
    const move = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!move) return;
    event.preventDefault();
    const next = (selected + move + reports.length) % reports.length;
    setSelected(next);
    document.getElementById(`${id}-tab-${next}`)?.focus();
  }

  return (
    <section className="grid lg:grid-cols-2" aria-labelledby="outcomes-title">
      <Reveal className="px-5 py-14 sm:px-8 lg:py-20">
        <h2 id="outcomes-title" className="text-2xl leading-[1.3] tracking-[-0.025em] text-balance">A no is still an answer</h2>
        <p className="mt-2 max-w-[44ch] text-base leading-[1.6] text-pretty text-muted-foreground">You won’t build everything people ask for. Close each report with a decision and a reason, so nothing sits there half read.</p>
        <div role="tablist" aria-label="Outcomes" className="mt-7 inline-flex rounded-xl bg-muted p-1" onKeyDown={onKeyDown}>
          {reports.map((item, index) => (
            <button
              key={item.id}
              id={`${id}-tab-${index}`}
              type="button"
              role="tab"
              aria-selected={index === selected}
              aria-controls={`${id}-panel`}
              tabIndex={index === selected ? 0 : -1}
              onClick={() => setSelected(index)}
              className={cn("relative h-9 rounded-md px-3 text-sm font-medium transition-colors duration-150 pointer-coarse:h-10", index === selected ? "text-foreground" : "text-muted-foreground hover:text-foreground")}
            >
              {index === selected && <Motion.span layoutId={`${id}-pill`} className="absolute inset-0 rounded-[8px] bg-popover shadow-(--shadow-control)" transition={reduce ? { duration: 0 } : { type: "spring", duration: 0.32, bounce: 0.12 }} />}
              <span className="relative inline-flex items-center gap-1.5"><HugeiconsIcon icon={icons[item.outcome]} size={15} strokeWidth={2} aria-hidden="true" />{item.outcome}</span>
            </button>
          ))}
        </div>
      </Reveal>
      <div className="hatch hatch-framed grid min-h-[360px] place-items-center border-border px-7 py-9 max-lg:border-t sm:p-14 lg:border-l">
        <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-tab-${selected}`} className="w-full max-w-[400px]">
          <AnimatePresence mode="wait" initial={false}>
            <Motion.div key={report.id} exit={{ opacity: 0, transition: { duration: 0.09 } }}>
              <Motion.div initial={{ opacity: 0, y: reduce ? 0 : 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.24, ease }} className="w-fit max-w-[88%] rounded-2xl rounded-bl-md bg-card px-4 py-3 shadow-(--shadow-control)">
                <p className="text-sm leading-[1.55]">{report.message}</p>
                <p className="mt-1 text-xs text-muted-foreground">{report.name}, {report.when}</p>
              </Motion.div>
              <Motion.div initial={{ opacity: 0, y: reduce ? 0 : 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28, delay: 0.16, ease }} className="ml-auto mt-3 w-fit max-w-[88%]">
                <p className="rounded-2xl rounded-br-md bg-primary px-4 py-3 text-sm leading-[1.55] text-white"><span className="font-semibold">{report.outcome}.</span> {report.reply}</p>
                <p className="mt-2 flex items-center justify-end gap-1.5 text-xs text-muted-foreground"><HugeiconsIcon icon={emailed ? Mail01Icon : NoteIcon} size={14} strokeWidth={1.8} aria-hidden="true" />{emailed ? `Emailed to ${report.name}, who asked to know` : "Kept with the report, for the whole team"}</p>
              </Motion.div>
            </Motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
