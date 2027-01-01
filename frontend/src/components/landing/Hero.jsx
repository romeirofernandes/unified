import { Link } from "react-router-dom";
import { motion as Motion, useReducedMotion } from "motion/react";
import { useAuth } from "@/hooks/use-auth";
import AnswerStream from "./AnswerStream";
import SelectionBox from "./SelectionBox";
import Wire from "./Wire";
import { tactileButtonBase, tactilePrimaryButton, tactileSecondaryButton } from "./buttonStyles";

// The headline is the first row of the list below it: feedback on the left, its answer on the right.
export default function Hero() {
  const { user } = useAuth();
  const reduce = useReducedMotion();
  return (
    <section aria-labelledby="landing-title">
      <div className="px-5 pt-14 pb-12 sm:px-8 sm:pt-20 lg:pt-24 lg:pb-16">
        <h1 id="landing-title" className="flex flex-col text-[clamp(1.9rem,4.5vw,3.25rem)] leading-[1.25] tracking-[-0.03em] whitespace-nowrap lg:flex-row lg:items-center">
          <span>Every piece of feedback </span>
          <Wire joined className="mx-4 mt-[0.15em] min-w-0 flex-1 max-lg:hidden">
            <Motion.span
              className="absolute inset-x-[9px] top-[3.5px] h-[2px] origin-left bg-ring"
              initial={{ scaleX: reduce ? 1 : 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.6, delay: 0.25, ease: [0.65, 0, 0.35, 1] }}
            />
          </Wire>
          <span className="max-lg:mt-1"><SelectionBox delay={0.8}>gets an answer</SelectionBox></span>
        </h1>
        <div className="mt-7 flex flex-col gap-7 lg:mt-9 lg:flex-row lg:items-center lg:justify-between">
          <p className="max-w-[64ch] text-base leading-[1.65] text-pretty text-muted-foreground sm:text-[17px]">
            People tell you what’s broken, then never hear back. unified keeps each report open until you’ve fixed it, planned it or said no.
          </p>
          <div className="flex shrink-0 flex-wrap gap-3">
            <Link className={`${tactileButtonBase} ${tactileSecondaryButton} h-10 px-4 text-[15px]`} to="/docs">Read the docs</Link>
            <Link className={`${tactileButtonBase} ${tactilePrimaryButton} h-10 px-4 text-[15px] max-lg:order-first`} to={user ? "/dashboard/inbox" : "/signup"}>
              {user ? "Open workspace" : "Start answering"}
            </Link>
          </div>
        </div>
      </div>
      <AnswerStream />
    </section>
  );
}
