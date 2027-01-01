import BrandMark from "@/components/shared/BrandMark";
import CodeBlock from "@/components/shared/CodeBlock";

const summary = "People like the new layout but keep losing their place.";
const items = ["Search forgets the last filter.", "The export button is hard to find on phones.", "Two people asked for a dark theme."];

const Items = ({ className = "" }) => <ol className={`list-decimal space-y-0.5 ps-5 ${className}`}>{items.map((item) => <li key={item}>{item}</li>)}</ol>;
const FakeButton = ({ children }) => <span className="rounded-md border border-border px-2.5 py-1 text-xs leading-5 font-medium">{children}</span>;

function Chat({ tag, children }) {
  return <div className="flex gap-3 p-4">
    <BrandMark className="size-9 shrink-0" />
    <div className="min-w-0 flex-1 space-y-2 text-[13px] leading-5">
      <p className="flex items-center gap-1.5"><span className="font-semibold">unified</span><span className="rounded bg-muted px-1 text-[10px] leading-4 font-medium text-muted-foreground">{tag}</span><span className="text-xs text-muted-foreground">9:00</span></p>
      {children}
    </div>
  </div>;
}

const messages = {
  slack: ({ name }) => <Chat tag="APP">
    <p className="text-[15px] leading-5 font-semibold break-words">3 new responses on {name}</p>
    <p>{summary}</p>
    <div><p className="font-semibold">What to address</p><Items /></div>
    <div className="flex flex-wrap gap-2 pt-1"><FakeButton>Open inbox</FakeButton><FakeButton>View responses</FakeButton></div>
  </Chat>,
  discord: ({ name }) => <Chat tag="APP">
    <p className="break-words">{name}<br />3 new responses</p>
    <p>{summary}</p>
    <div><p>What to address</p><ul className="list-disc space-y-0.5 ps-4">{items.map((item) => <li key={item}>{item}</li>)}</ul></div>
    <p className="text-muted-foreground">View responses: <span className="underline underline-offset-2">your inbox link</span></p>
  </Chat>,
  email: ({ name }) => <div className="space-y-3 p-5 text-[13px] leading-5">
    <p className="flex items-center gap-2 pb-1 font-semibold"><BrandMark className="size-5" />unified</p>
    <p className="text-xs text-muted-foreground">Feedback digest</p>
    <p className="text-lg leading-6 font-semibold break-words">{name}</p>
    <p className="w-fit rounded-md bg-muted px-2 py-0.5 text-xs">3 new responses</p>
    <p>{summary}</p>
    <div><p className="text-xs text-muted-foreground">What to address</p><Items className="mt-1" /></div>
    <span className="inline-block rounded-lg bg-primary px-3 py-1.5 text-xs leading-5 font-semibold text-primary-foreground">View responses</span>
  </div>,
};

/** A made-up message in the shape the real one has, so nobody has to send a test to picture it. */
export default function MessagePreview({ channel, project }) {
  if (channel === "webhook") {
    const code = JSON.stringify({ type: "feedback.created", project: { name: project.name }, feedback: { text: items[0], outcome: null, url: "https://…" } }, null, 2);
    return <CodeBlock code={code} label="What gets sent" language="json" />;
  }
  const Message = messages[channel];
  return <figure className="min-w-0 space-y-3">
    <figcaption className="text-sm font-medium text-muted-foreground">What arrives</figcaption>
    <div className="overflow-hidden rounded-xl border border-border bg-background"><Message name={project.name} /></div>
    <p className="text-[13px] leading-5 text-pretty text-muted-foreground">A made-up example. Yours sums up what people really wrote.</p>
  </figure>;
}
