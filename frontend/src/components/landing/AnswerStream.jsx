import { useEffect, useRef, useState } from "react";
import { useInView, useReducedMotion } from "motion/react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon, Clock01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import FallbackAvatar from "@/components/fallback-avatar";
import { cn } from "@/lib/utils";
import Cursor from "./Cursor";
import Wire from "./Wire";
import { feed } from "./story";

const icons = { Fixed: Tick02Icon, Planned: Clock01Icon, Declined: Cancel01Icon };
const SHOWN = 4;
// A report arrives, someone draws the line to an answer, and the answer lands.
const phases = [["arrive", 1500], ["draw", 900], ["land", 2400]];

const line = "absolute origin-left transition-[scale,background-color] duration-900 ease-[cubic-bezier(0.65,0,0.35,1)]";

function Row({ report, place, phase }) {
  const joined = phase === "land";
  // Only the newest line is in color. Answered ones step back.
  const quiet = place ? "bg-(--rail)" : "bg-ring";
  const drawn = phase !== "arrive";
  return (
    <li
      className={cn("absolute inset-x-0 top-0 transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.23,1,0.32,1)]", place >= SHOWN ? "opacity-0" : place === SHOWN - 1 && "max-md:opacity-0")}
      style={{ transform: `translateY(calc(var(--row) * ${place}))` }}
    >
      <div className="flex animate-in items-center fade-in slide-in-from-top-4 duration-500 max-md:flex-col max-md:items-stretch max-md:gap-3">
        <div className="flex h-[68px] items-center gap-3 rounded-xl bg-(--raised) px-4 shadow-(--shadow-raised) max-md:mr-[10%] md:w-[43%] md:shrink-0">
          <FallbackAvatar name={report.name} size={32} />
          <div className="min-w-0">
            <p className="text-sm leading-5 font-medium lg:text-[15px]">{report.message}</p>
            <p className="text-xs leading-5 text-muted-foreground">{report.name}</p>
          </div>
        </div>

        <Wire quiet={place > 0} joined={joined} className="min-w-0 flex-1 max-md:hidden">
          <span className={cn(line, "inset-x-[9px] top-[3.5px] h-[2px]", !drawn && "scale-x-0", quiet)} />
          <span className={cn("absolute inset-x-[9px] top-[4px] ease-[cubic-bezier(0.65,0,0.35,1)]", phase === "draw" ? "opacity-100" : "opacity-0", !drawn && "-translate-x-full")} style={{ transitionProperty: "transform, translate, opacity", transitionDuration: "900ms, 900ms, 180ms" }}>
            <Cursor className="absolute left-full top-0 z-10 size-5 text-foreground" />
          </span>
        </Wire>

        <div className="relative max-md:ml-[10%] md:w-[38%] md:shrink-0">
          <span aria-hidden="true" className={cn("absolute right-full top-[-12px] mr-1 h-[46px] w-[5%] min-w-4 rounded-bl-lg border-b-2 border-l-2 transition-colors duration-300 md:hidden", drawn && !place ? "border-ring" : "border-(--rail)")} />
          <div className={cn("flex h-[68px] items-center rounded-xl border border-dashed px-4 transition-[background-color,border-color,box-shadow] duration-200", joined ? "border-transparent bg-(--raised) shadow-(--shadow-raised)" : "border-(--rail) bg-(--panel)")}>
            {joined ? (
              <div className="flex animate-in items-center gap-3 fade-in zoom-in-95 duration-250">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground dark:bg-white/10 dark:text-foreground"><HugeiconsIcon icon={icons[report.outcome]} size={16} strokeWidth={2.2} /></span>
                <p className="text-sm leading-5 lg:text-[15px]"><span className="font-semibold">{report.outcome}.</span> <span className="text-muted-foreground">{report.reply}</span></p>
              </div>
            ) : <p className="text-sm text-muted-foreground">No answer yet</p>}
          </div>
        </div>
      </div>
    </li>
  );
}

export default function AnswerStream() {
  const reduce = useReducedMotion();
  const root = useRef(null);
  const inView = useInView(root, { amount: 0.3 });
  const [held, setHeld] = useState(false);
  // Opens with a full list, so the page never starts empty.
  const [beat, setBeat] = useState(SHOWN * phases.length);

  const newest = Math.floor(beat / phases.length);
  const phase = reduce ? "land" : phases[beat % phases.length][0];

  useEffect(() => {
    if (reduce || held || !inView) return;
    const timer = setTimeout(() => setBeat((value) => value + 1), phases[beat % phases.length][1]);
    return () => clearTimeout(timer);
  }, [beat, held, inView, reduce]);

  // Resting the pointer on the list holds it still, so there is time to read.
  return (
    <div ref={root} onPointerEnter={(event) => setHeld(event.pointerType === "mouse")} onPointerLeave={() => setHeld(false)} className="hatch hatch-framed overflow-clip border-y border-border px-6 py-8 sm:px-[52px] sm:py-[56px] [--row:172px] md:[--row:84px]">
      <div role="img" aria-label="Reports come in on the left. Each one is joined to an answer on the right: fixed, planned or declined, with a reason.">
        <ol aria-hidden="true" className="relative m-0 h-[calc(var(--row)*3-24px)] list-none p-0 select-none md:h-[calc(var(--row)*4-16px)]">
          {Array.from({ length: SHOWN + 1 }, (_, place) => {
            const serial = newest - place;
            // Newest first: the list runs backwards through the sample reports.
            const report = feed[(feed.length * 1000 - serial + SHOWN) % feed.length];
            return <Row key={serial} report={report} place={place} phase={place === 0 ? phase : "land"} />;
          })}
        </ol>
      </div>
    </div>
  );
}
