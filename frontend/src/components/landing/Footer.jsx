import { Link } from "react-router-dom";
import { useAuth } from "@/hooks/use-auth";
import Brand from "@/components/shared/Brand";
import DitherSky from "./DitherSky";
import Reveal from "./Reveal";
import { tactileButtonBase, tactilePrimaryButton } from "./buttonStyles";

const linkClass = "py-2 text-inherit no-underline transition-colors duration-150 hover:text-[#24231f] dark:hover:text-white";

export default function Footer() {
  const { user } = useAuth();
  return (
    <footer>
      <section className="relative isolate px-5 pb-[clamp(16rem,38vw,26rem)] pt-20 text-center sm:px-8" aria-labelledby="landing-cta-title">
        <DitherSky className="absolute inset-0 -z-10" />
        <Reveal>
          <h2 id="landing-cta-title" className="mx-auto max-w-[14ch] font-serif text-[clamp(2.4rem,6vw,4.75rem)] leading-[1.02] tracking-[-0.035em] text-balance">Someone’s waiting to hear back.</h2>
          <Link className={`${tactileButtonBase} ${tactilePrimaryButton} mt-8 h-11 px-5 text-[15px]`} to={user ? "/dashboard" : "/signup"}>{user ? "Open workspace" : "Start answering"}</Link>
        </Reveal>
      </section>
      <div className="px-5 py-6 sm:px-8">
        <div className="mx-auto flex w-full max-w-[1120px] flex-wrap items-center justify-between gap-x-6 gap-y-3 text-sm text-[#65625b] dark:text-[#aaa69e]">
          <Brand />
          <nav className="flex items-center gap-5" aria-label="Footer navigation">
            <Link className={linkClass} to="/docs">Docs</Link>
            <a className={linkClass} href="https://www.npmjs.com/package/unified-sdk" target="_blank" rel="noreferrer">npm</a>
            <span className="tabular-nums">© {new Date().getFullYear()} unified</span>
          </nav>
        </div>
      </div>
    </footer>
  );
}
