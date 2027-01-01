import { Link } from "react-router-dom";
import { useAuth } from "@/hooks/use-auth";
import Brand from "@/components/shared/Brand";
import Drawing from "@/components/shared/Drawing";
import Reveal from "./Reveal";
import { tactileButtonBase, tactilePrimaryButton } from "./buttonStyles";

const linkClass = "py-2 text-inherit no-underline transition-colors duration-150 hover:text-foreground";

export function FooterBar() {
  return <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-6 text-sm text-muted-foreground sm:px-8">
    <Brand />
    <nav className="flex items-center gap-5" aria-label="Footer navigation">
      <Link className={linkClass} to="/docs">Docs</Link>
      <Link className={linkClass} to="/privacy">Privacy</Link>
      <a className={linkClass} href="https://www.npmjs.com/package/unified-sdk" target="_blank" rel="noreferrer">npm</a>
      <span className="tabular-nums">© {new Date().getFullYear()} unified</span>
    </nav>
  </div>;
}

export default function Footer() {
  const { user } = useAuth();
  return (
    <footer>
      <section className="px-5 pt-16 text-center sm:px-8 sm:pt-24" aria-labelledby="landing-cta-title">
        <Reveal>
          <h2 id="landing-cta-title" className="text-[clamp(1.6rem,4.6vw,2.25rem)] leading-[1.3] tracking-[-0.03em] text-balance">Someone’s waiting to hear back</h2>
          <p className="mx-auto mt-3 max-w-[42ch] text-base leading-[1.6] text-pretty text-muted-foreground">Start with one form and one honest answer.</p>
          <Link className={`${tactileButtonBase} ${tactilePrimaryButton} mt-6 h-10 px-4 text-[15px]`} to={user ? "/dashboard/inbox" : "/signup"}>{user ? "Open workspace" : "Start answering"}</Link>
        </Reveal>
        <Drawing figure="computer" prompt="Did anyone read this?" answer="Yes. It’s fixed, and thank you for telling us." brand="unified" className="mx-auto mt-12 mb-16 w-full max-w-[520px]" />
      </section>
      <div className="rule" />
      <FooterBar />
    </footer>
  );
}
