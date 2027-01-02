import Navbar from "@/components/landing/Navbar";
import { FooterBar } from "@/components/landing/Footer";
import { intro, sectionsWith, updated } from "@/lib/privacy";

const sections = sectionsWith(import.meta.env.VITE_CONTACT_EMAIL);

export default function Privacy() {
  return <div className="min-h-svh bg-background text-foreground">
    <Navbar />
    <div className="px-3 sm:px-6">
      <div className="rails mx-auto flex min-h-[calc(100svh-4rem)] w-full max-w-[1152px] flex-col px-[2px]">
        <main className="mx-auto w-full max-w-2xl flex-1 px-5 py-12 sm:px-8 sm:py-20">
          <header className="space-y-3">
            <h1 className="text-[clamp(1.75rem,5vw,2.25rem)] leading-tight tracking-[-0.03em]">Privacy</h1>
            <p className="text-pretty text-base leading-7 text-muted-foreground">{intro}</p>
            <p className="text-sm text-muted-foreground">Updated {updated}</p>
          </header>
          <div className="mt-12 space-y-12">
            {sections.map(({ id, title, text, items, after, link }) => <section key={id} id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24 space-y-4 text-[15px] leading-7">
              <h2 id={`${id}-title`} className="text-xl leading-7 tracking-[-0.02em]">{title}</h2>
              {text && <p className="text-pretty">{text}</p>}
              {items && <ul className="list-disc space-y-2.5 ps-5 marker:text-ring">{items.map((item) => <li key={item} className="text-pretty ps-1">{item}</li>)}</ul>}
              {after && <p className="text-pretty">{after}</p>}
              {link && <a href={link.href} {...(link.href.startsWith("mailto:") ? {} : { target: "_blank", rel: "noreferrer" })} className="inline-block max-w-full break-words rounded-sm font-medium underline decoration-ring/50 underline-offset-4 transition-colors hover:decoration-ring">{link.label}</a>}
            </section>)}
          </div>
        </main>
        <div className="rule" />
        <FooterBar />
      </div>
    </div>
  </div>;
}
