import { useId, useState } from "react";
import { AnimatePresence, motion as Motion, useReducedMotion } from "motion/react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon, Clock01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { cn } from "@/lib/utils";
import Reveal from "./Reveal";
import { outcomes } from "./story";

const icons = { fixed: Tick02Icon, planned: Clock01Icon, declined: Cancel01Icon };
const ease = [0.23, 1, 0.32, 1];

export default function Outcomes() {
  const id = useId();
  const reduce = useReducedMotion();
  const [selected, setSelected] = useState(0);
  const outcome = outcomes[selected];

  function onKeyDown(event) {
    const move = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!move) return;
    event.preventDefault();
    const next = (selected + move + outcomes.length) % outcomes.length;
    setSelected(next);
    document.getElementById(`${id}-tab-${next}`)?.focus();
  }

  return (
    <section className="px-5 py-24 sm:px-8 sm:py-32" aria-labelledby="outcomes-title">
      <div className="mx-auto w-full max-w-[1120px]">
        <Reveal className="max-w-[620px]">
          <h2 id="outcomes-title" className="font-serif text-[clamp(2rem,4.4vw,3.6rem)] leading-[1.05] tracking-[-0.03em] text-balance">A no is still an answer.</h2>
          <p className="mt-4 max-w-[48ch] text-base leading-[1.65] text-pretty text-[#5e5b54] dark:text-[#b8b4ab]">You won’t build everything people ask for. Close each report with a decision and a reason, so it never sits there half read.</p>
        </Reveal>
        <Reveal delay={0.08} className="mt-10 grid gap-8 border-t border-[#24231f]/12 pt-8 md:grid-cols-[180px_minmax(0,1fr)] md:gap-16 dark:border-white/12">
          <div role="tablist" aria-label="Outcomes" className="flex gap-1 md:flex-col" onKeyDown={onKeyDown}>
            {outcomes.map((item, index) => (
              <button
                key={item.id}
                id={`${id}-tab-${index}`}
                type="button"
                role="tab"
                aria-selected={index === selected}
                aria-controls={`${id}-panel`}
                tabIndex={index === selected ? 0 : -1}
                onClick={() => setSelected(index)}
                className={cn("flex h-11 flex-1 items-center justify-center gap-2.5 rounded-lg px-3 text-[15px] transition-[background-color,color] duration-150 md:flex-none md:justify-start", index === selected ? "bg-[#24231f]/6 text-[#24231f] dark:bg-white/10 dark:text-white" : "text-[#65625b] hover:text-[#24231f] dark:text-[#aaa69e] dark:hover:text-white")}
              >
                <HugeiconsIcon icon={icons[item.id]} size={17} strokeWidth={1.8} aria-hidden="true" />
                {item.label}
              </button>
            ))}
          </div>
          <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-tab-${selected}`} className="min-h-[250px] sm:min-h-[210px]">
            <AnimatePresence mode="wait" initial={false}>
              <Motion.div
                key={outcome.id}
                initial={{ opacity: 0, transform: reduce ? "none" : "translateY(6px)" }}
                animate={{ opacity: 1, transform: reduce ? "none" : "translateY(0px)", transition: { duration: 0.2, ease } }}
                exit={{ opacity: 0, transition: { duration: 0.09 } }}
              >
                <p className="max-w-[26ch] font-serif text-[clamp(1.5rem,3vw,2.25rem)] leading-[1.25] tracking-[-0.02em] text-balance">“{outcome.message}”</p>
                <p className="mt-3 text-[13px] text-[#6b675f] dark:text-[#aaa69e]">{outcome.from}</p>
                <p className="mt-6 max-w-[52ch] text-base leading-[1.6]"><span className="font-medium">{outcome.label}.</span> <span className="text-[#5e5b54] dark:text-[#b8b4ab]">{outcome.note}</span></p>
              </Motion.div>
            </AnimatePresence>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
