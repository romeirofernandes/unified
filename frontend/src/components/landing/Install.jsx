import { Link } from "react-router-dom";
import CopyButton from "@/components/shared/CopyButton";
import Reveal from "./Reveal";

const command = "npm install unified-sdk";

export default function Install() {
  return (
    <section className="px-5 pb-24 sm:px-8 sm:pb-32" aria-labelledby="install-title">
      <Reveal className="mx-auto grid w-full max-w-[1120px] items-center gap-8 border-t border-[#24231f]/12 pt-12 md:grid-cols-2 md:gap-16 dark:border-white/12">
        <div>
          <h2 id="install-title" className="font-serif text-[clamp(1.75rem,3vw,2.5rem)] leading-[1.1] tracking-[-0.025em]">Add it to your React app</h2>
          <p className="mt-3 max-w-[44ch] text-base leading-[1.65] text-pretty text-[#5e5b54] dark:text-[#b8b4ab]">Install the widget, give it your project ID and it’s live. The <Link className="text-inherit underline decoration-[#7c99d7] underline-offset-4 transition-colors duration-150 hover:text-[#24231f] dark:hover:text-white" to="/docs">docs</Link> cover Vite, Next.js and using your own form.</p>
        </div>
        <div className="flex items-center justify-between gap-3 rounded-xl bg-[#24231f]/5 py-2 pl-5 pr-2 dark:bg-white/6">
          <code className="min-w-0 overflow-x-auto whitespace-nowrap font-mono text-sm">{command}</code>
          <CopyButton value={command} label="install command" />
        </div>
      </Reveal>
    </section>
  );
}
