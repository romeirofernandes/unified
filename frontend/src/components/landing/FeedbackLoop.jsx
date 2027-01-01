import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AnimatePresence, animate, motion as Motion, useInView, useMotionValue, useReducedMotion, useTransform } from "motion/react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Tick02Icon } from "@hugeicons/core-free-icons";
import { Resting } from "@/components/anatomy/resting";
import { cn } from "@/lib/utils";
import Drawing from "@/components/shared/Drawing";
import Reveal from "./Reveal";
import { steps } from "./story";

const STEP_SECONDS = 6;
const REST_SECONDS = 2.4;
const RADIUS = 70;
const LENGTH = 2 * Math.PI * RADIUS;

const drawings = [
  { figure: "phone", app: "Feedback", time: "9:14", date: "Tuesday, June 9", notifications: [{ label: "Ava", value: "Where’s export?" }, { label: "Noah", value: "Can’t export here" }, { label: "Mia", value: "Export is missing" }] },
  { figure: "sorter", labels: ["Export", "Sign in", "Billing", "Search", "Charts", "Emails"], featured: 0, title: "Export", line: "3 people, one issue", name: "unified" },
  { figure: "conveyor", steps: ["Draft", "Review", "Merge"], startLabel: "Start" },
  { figure: "mailbox", name: "unified", message: "It’s fixed", note: "Thanks for telling us" },
];

// The four cells run clockwise, so the ring in the middle passes through them in order.
const places = ["lg:order-1 lg:border-r lg:border-b", "lg:order-2 lg:border-b", "lg:order-4", "lg:order-3 lg:border-r"];
// The corner of each drawing that the ring sits on.
const notches = ["bottom-right", "bottom-left", "top-left", "top-right"];

function Step({ step, index, active, playing }) {
  const top = index < 2;
  return (
    <li className={cn("flex flex-col border-border max-lg:border-t", !top && "lg:flex-col-reverse", places[index])}>
      <p className="max-w-[46ch] px-5 py-6 font-heading text-base leading-[1.45] font-medium tracking-[-0.015em] text-pretty text-muted-foreground sm:px-8">
        <span className="font-semibold text-foreground">{step.lead}</span> {step.text}
      </p>
      <div data-notch={notches[index]} className={cn("hatch hatch-framed flex flex-1 items-center justify-center px-8 py-10 sm:py-16", top ? "border-t border-border" : "max-lg:border-t lg:border-b", index % 2 === (top ? 0 : 1) ? "lg:pr-16" : "lg:pl-16")}>
        <Resting value={!active}>
          <Drawing loop playing={playing} {...drawings[index]} className="w-full max-w-[380px]" />
        </Resting>
      </div>
    </li>
  );
}

function Ring({ progress, active, closed, onHold, still }) {
  const offset = useTransform(progress, (value) => LENGTH * (1 - value / steps.length));
  const angle = useTransform(progress, (value) => (value / steps.length) * 360);
  return (
    <div onPointerEnter={(event) => onHold(event.pointerType === "mouse")} onPointerLeave={() => onHold(false)} className="relative grid size-[176px] place-items-center rounded-full bg-background shadow-(--shadow-panel)">
      <svg viewBox="0 0 176 176" fill="none" className="absolute inset-0" aria-hidden="true">
        <circle cx="88" cy="88" r={RADIUS} stroke="var(--rail)" strokeWidth="2" strokeLinecap="round" strokeDasharray="0 7.33" />
        <Motion.circle cx="88" cy="88" r={RADIUS} stroke="var(--ring)" strokeWidth="3" strokeLinecap="round" strokeDasharray={LENGTH} style={{ strokeDashoffset: offset }} transform="rotate(180 88 88)" />
        {!still && (
          <Motion.g style={{ rotate: angle, transformBox: "view-box", transformOrigin: "center" }}>
            <circle cx={88 - RADIUS} cy="88" r="6" fill="var(--ring)" stroke="var(--background)" strokeWidth="3" />
          </Motion.g>
        )}
      </svg>
      <div className="text-center">
        <p className="text-xs text-muted-foreground">Ava’s report</p>
        <div className="relative mt-0.5 h-6 w-[100px] font-heading text-[15px] font-semibold tracking-[-0.02em]">
          <AnimatePresence mode="popLayout" initial={false}>
            <Motion.span
              key={closed ? "closed" : active}
              className="absolute inset-0 inline-flex items-center justify-center gap-1"
              initial={still ? false : { opacity: 0, transform: "translateY(8px)", filter: "blur(3px)" }}
              animate={{ opacity: 1, transform: "translateY(0px)", filter: "blur(0px)" }}
              exit={still ? undefined : { opacity: 0, transform: "translateY(-8px)", filter: "blur(3px)" }}
              transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
            >
              {closed && <HugeiconsIcon icon={Tick02Icon} size={16} strokeWidth={2.2} className="text-ring" aria-hidden="true" />}
              {closed ? "Loop closed" : steps[active].ring}
            </Motion.span>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

const wide = "(min-width: 1024px)";
const watchWidth = (notify) => {
  const query = window.matchMedia(wide);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};

export default function FeedbackLoop() {
  // On small screens the ring has scrolled away, so every drawing plays while it is visible.
  const together = useSyncExternalStore(watchWidth, () => window.matchMedia(wide).matches, () => true);
  const reduce = useReducedMotion();
  const area = useRef(null);
  const inView = useInView(area, { amount: 0.2 });
  const progress = useMotionValue(reduce ? steps.length : 0);
  // Resting the pointer on the ring holds everything still.
  const [held, setHeld] = useState(false);
  const playing = !held;
  const [active, setActive] = useState(0);
  // A drawing is woken at the start of its step, plays through once, then rests until the next turn.
  const [waking, setWaking] = useState(true);
  const [closed, setClosed] = useState(!!reduce);

  useEffect(() => progress.on("change", (value) => {
    setActive(Math.min(Math.floor(value), steps.length - 1));
    setWaking(value % 1 < 0.2);
    setClosed(value >= steps.length);
  }), [progress]);

  useEffect(() => {
    if (reduce) {
      progress.set(steps.length);
      return;
    }
    if (!playing || !inView) return;
    let run;
    let rest;
    const go = () => {
      if (progress.get() >= steps.length) progress.set(0);
      run = animate(progress, steps.length, {
        duration: (steps.length - progress.get()) * STEP_SECONDS,
        ease: "linear",
        onComplete: () => { rest = setTimeout(go, REST_SECONDS * 1000); },
      });
    };
    go();
    return () => {
      run?.stop();
      clearTimeout(rest);
    };
  }, [playing, inView, reduce, progress]);

  return (
    <section aria-labelledby="loop-title">
      <Reveal className="px-5 pt-16 pb-10 sm:px-8 sm:pt-20">
        <h2 id="loop-title" className="text-2xl leading-[1.3] tracking-[-0.025em] text-balance">One report, all the way round</h2>
        <p className="mt-2 max-w-[52ch] text-base leading-[1.6] text-pretty text-muted-foreground">Ava can’t find the export button. This is what it takes to get back to them, and unified does the parts that people forget.</p>
      </Reveal>
      <div ref={area} className="relative">
        <div className="grid place-items-center pb-10 lg:pointer-events-none lg:absolute lg:inset-0 lg:z-10 lg:pb-0 lg:*:pointer-events-auto">
          <Ring progress={progress} active={active} closed={closed} onHold={setHeld} still={!!reduce} />
        </div>
        <ol className="m-0 grid list-none p-0 lg:auto-rows-fr lg:grid-cols-2 lg:border-t lg:border-border">
          {steps.map((step, index) => <Step key={step.id} step={step} index={index} playing={playing} active={playing && (!together || (!closed && waking && active === index))} />)}
        </ol>
      </div>
    </section>
  );
}
