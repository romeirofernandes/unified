import { Link } from "react-router-dom";
import { useAuth } from "@/hooks/use-auth";
import DitherSky from "./DitherSky";
import Reveal from "./Reveal";
import { report } from "./story";
import { tactileButtonBase, tactilePrimaryButton, tactileSecondaryButton } from "./buttonStyles";

export default function Hero() {
  const { user } = useAuth();
  return (
    <section className="relative isolate -mt-16 flex min-h-[min(100svh,980px)] flex-col px-5 pt-16 sm:px-8" aria-labelledby="landing-title">
      <DitherSky className="absolute inset-0 -z-10" />
      <div className="mx-auto w-full max-w-[1120px] pt-[clamp(3.5rem,11vh,7.5rem)]">
        <Reveal>
          <h1 id="landing-title" className="max-w-[13ch] font-serif text-[clamp(2.9rem,7.6vw,6.25rem)] leading-[0.98] tracking-[-0.035em] text-balance">
            Every piece of feedback gets an answer.
          </h1>
        </Reveal>
        <Reveal delay={0.08}>
          <p className="mt-6 max-w-[46ch] text-[17px] leading-[1.6] text-pretty text-[#4b4842] dark:text-[#d0ccc3]">
            People tell you what’s broken, then never hear back. unified keeps each report open until you’ve fixed it, planned it or said no.
          </p>
        </Reveal>
        <Reveal delay={0.16} className="mt-8 flex flex-wrap gap-2.5">
          <Link className={`${tactileButtonBase} ${tactilePrimaryButton} h-11 px-5 text-[15px]`} to={user ? "/dashboard" : "/signup"}>
            {user ? "Open workspace" : "Start answering"}
          </Link>
          <Link className={`${tactileButtonBase} ${tactileSecondaryButton} h-11 px-5 text-[15px]`} to="/docs">Read the docs</Link>
        </Reveal>
      </div>
      <Reveal delay={0.3} className="mx-auto mt-auto w-full max-w-[1120px] pb-14 pt-16 sm:pb-20">
        <figure className="ml-auto max-w-[400px] rounded-2xl bg-[#fffefa] p-6 text-[#24231f] shadow-[0_1px_2px_rgb(28_40_70_/_12%),0_18px_48px_rgb(28_40_70_/_22%)] dark:bg-[#1e1e1d] dark:text-[#f4f1e9]">
          <blockquote className="font-serif text-[22px] leading-[1.35] tracking-[-0.01em]">“{report.message}”</blockquote>
          <figcaption className="mt-4 text-[13px] text-[#6b675f] dark:text-[#aaa69e]">{report.name}, {report.when}. Still waiting.</figcaption>
        </figure>
      </Reveal>
    </section>
  );
}
