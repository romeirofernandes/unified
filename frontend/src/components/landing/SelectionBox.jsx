import { motion as Motion, useReducedMotion } from "motion/react";
import Cursor from "./Cursor";

const corners = ["left-0 top-0", "left-full top-0", "left-0 top-full", "left-full top-full"];
const ease = [0.65, 0, 0.35, 1];

// Someone drags a selection around the words, like in a design tool.
// The idea comes from Aceternity UI's Pointer Highlight.
export default function SelectionBox({ children, delay = 0.45 }) {
  const reduce = useReducedMotion();
  const draw = { duration: 0.9, delay, ease };
  const drawn = { width: "100%", height: "100%" };
  return (
    <span className="relative inline-block px-[0.22em]">
      {children}
      <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-[0.12em] -bottom-[0.1em]">
        <Motion.span
          className="absolute left-0 top-0 block border border-primary bg-primary/7 dark:border-ring dark:bg-ring/12"
          initial={reduce ? drawn : { width: "0%", height: "0%" }}
          animate={drawn}
          transition={draw}
        >
          {corners.map((corner) => (
            <span key={corner} className={`absolute size-[7px] -translate-x-1/2 -translate-y-1/2 border border-primary bg-background dark:border-ring ${corner}`} />
          ))}
        </Motion.span>
        <Motion.span
          className="absolute block"
          initial={reduce ? { left: "100%", top: "100%" } : { left: "0%", top: "0%", opacity: 0 }}
          animate={{ left: "100%", top: "100%", opacity: 1 }}
          transition={{ ...draw, opacity: { duration: 0.15, delay: delay - 0.1 } }}
        >
          <Cursor className="size-[18px] translate-x-1 translate-y-1 text-primary dark:text-ring" />
        </Motion.span>
      </span>
    </span>
  );
}
