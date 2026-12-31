import { Link } from "react-router-dom";
import { useAuth } from "@/hooks/use-auth";
import InboxPreview from "./InboxPreview";
import Reveal from "./Reveal";
import SelectionBox from "./SelectionBox";
import { tactileButtonBase, tactilePrimaryButton, tactileSecondaryButton } from "./buttonStyles";

export default function Hero() {
  const { user } = useAuth();
  return (
    <section aria-labelledby="landing-title">
      <div className="px-5 pt-16 pb-14 text-center sm:px-8 sm:pt-24 sm:pb-16">
        <h1 id="landing-title" className="text-[clamp(1.75rem,5.4vw,2.75rem)] leading-[1.3] tracking-[-0.032em]">
          Every piece of feedback<br /><SelectionBox>gets an answer</SelectionBox>
        </h1>
        <p className="mx-auto mt-5 max-w-[47ch] text-base leading-[1.65] text-balance text-muted-foreground sm:text-[17px]">
          People tell you what’s broken, then never hear back. unified keeps each report open until you’ve fixed it, planned it or said no.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link className={`${tactileButtonBase} ${tactilePrimaryButton} h-10 px-4 text-[15px]`} to={user ? "/dashboard" : "/signup"}>
            {user ? "Open workspace" : "Start answering"}
          </Link>
          <Link className={`${tactileButtonBase} ${tactileSecondaryButton} h-10 px-4 text-[15px]`} to="/docs">Read the docs</Link>
        </div>
      </div>
      <div className="hatch border-y border-border p-3 sm:p-8 lg:p-10">
        <Reveal delay={0.1}><InboxPreview /></Reveal>
      </div>
    </section>
  );
}
