import { useEffect, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { GitPullRequestIcon, Link04Icon, Mail01Icon } from "@hugeicons/core-free-icons";
import { cn } from "@/lib/utils";
import { report, steps } from "./story";

function Entry({ icon, title, children }) {
  return (
    <div className="grid grid-cols-[28px_minmax(0,1fr)] gap-3">
      <span className="relative z-10 grid size-7 place-items-center rounded-full bg-[#e7eaf1] text-[#4b699f] dark:bg-[#26304a] dark:text-[#b9c9e8]">
        <HugeiconsIcon icon={icon} size={15} strokeWidth={1.8} aria-hidden="true" />
      </span>
      <div className="min-w-0 pt-1">
        <p className="text-sm font-medium">{title}</p>
        <div className="mt-1.5 text-[13px] leading-5 text-[#65625b] dark:text-[#aaa69e]">{children}</div>
      </div>
    </div>
  );
}

const entries = {
  issue: (
    <Entry icon={Link04Icon} title="Export is missing on phones">
      <p>“No way to export from mobile?”</p>
      <p>“Had to open my laptop just to export.”</p>
    </Entry>
  ),
  fix: (
    <Entry icon={GitPullRequestIcon} title="Draft pull request, ready to review">
      <pre className="mt-1 overflow-x-auto rounded-lg bg-[#24231f]/4 py-2 font-mono text-[12px] leading-6 dark:bg-white/5"><code>
        <span className="block px-3 text-[#96403c] dark:text-[#e39a95]">{'- <ExportButton className="hidden md:flex" />'}</span>
        <span className="block px-3 text-[#47613f] dark:text-[#a9c4a0]">{"+ <ExportButton />"}</span>
      </code></pre>
    </Entry>
  ),
  reply: (
    <Entry icon={Mail01Icon} title="Sent to Ava">
      <p>Thanks for your feedback. We’ve shipped: export on phones.</p>
    </Entry>
  ),
};

function ReportCard({ step }) {
  return (
    <div className="rounded-2xl bg-[#fffefa] p-6 shadow-[0_0_0_1px_rgb(36_35_31_/_7%),0_1px_2px_rgb(36_35_31_/_5%),0_16px_40px_rgb(36_35_31_/_7%)] sm:p-7 dark:bg-[#1c1c1b] dark:shadow-[0_0_0_1px_rgb(255_255_255_/_8%)]">
      <blockquote className="font-serif text-[22px] leading-[1.35] tracking-[-0.01em]">“{report.message}”</blockquote>
      <p className="mt-3 text-[13px] text-[#6b675f] dark:text-[#aaa69e]">{report.name}, {report.when}</p>
      {steps.slice(1).map(({ id }, index) => {
        const open = index < step;
        return (
          <div key={id} inert={!open} className={cn("grid transition-[grid-template-rows,opacity] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-opacity", open ? "grid-rows-[1fr] opacity-100 duration-500" : "grid-rows-[0fr] opacity-0 duration-300")}>
            <div className="min-h-0 overflow-hidden">
              <div className={cn("relative pt-6 before:absolute before:left-[13.5px] before:top-0 before:w-px before:bg-[#24231f]/10 dark:before:bg-white/12", index + 1 < step ? "before:bottom-0" : "before:h-8")}>{entries[id]}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function ReportStory() {
  const items = useRef([]);
  const [active, setActive] = useState(0);

  useEffect(() => {
    const observer = new IntersectionObserver((changes) => {
      for (const change of changes) if (change.isIntersecting) setActive(Number(change.target.dataset.step));
    }, { rootMargin: "-50% 0px -50% 0px" });
    items.current.forEach((item) => item && observer.observe(item));
    return () => observer.disconnect();
  }, []);

  return (
    <section className="px-5 sm:px-8" aria-label="What happens to one report">
      <div className="mx-auto grid w-full max-w-[1120px] gap-x-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,480px)]">
        <ol className="m-0 list-none p-0 pt-20 lg:py-[14vh]">
          {steps.map((step, index) => (
            <li key={step.id} ref={(node) => { items.current[index] = node; }} data-step={index} className="pb-16 lg:flex lg:min-h-[60vh] lg:flex-col lg:justify-center lg:pb-0">
              <div className={cn("transition-opacity duration-300 ease-out", active !== index && "lg:opacity-35")}>
                <h2 className="max-w-[16ch] font-serif text-[clamp(2rem,3.6vw,3.1rem)] leading-[1.08] tracking-[-0.025em] text-balance">{step.title}</h2>
                <p className="mt-4 max-w-[44ch] text-base leading-[1.65] text-pretty text-[#5e5b54] dark:text-[#b8b4ab]">{step.text}</p>
              </div>
              <div className="mt-7 lg:hidden"><ReportCard step={index} /></div>
            </li>
          ))}
        </ol>
        <div className="hidden lg:block" aria-hidden="true">
          <div className="sticky top-0 flex h-svh items-center"><div className="w-full"><ReportCard step={active} /></div></div>
        </div>
      </div>
    </section>
  );
}
