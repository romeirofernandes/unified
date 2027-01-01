import CopyButton from "@/components/shared/CopyButton";
import { pinsToMarkdown } from "../../../../shared/pins.mjs";

/** The exact parts of the page someone pointed at, ready to paste into an editor. */
export default function Pins({ pins = [], title }) {
  if (!pins.length) return null;
  return <section aria-label="What they pointed at" className="space-y-3">
    <div className="flex items-center justify-between gap-3"><h3 className="text-[13px] leading-5 text-muted-foreground">What they pointed at</h3><CopyButton value={pinsToMarkdown(pins, { title })} label="for your editor" /></div>
    <ol className="divide-y divide-border rounded-xl border border-border bg-card">{pins.map((pin, index) => <li key={pin._id || index} className="flex gap-3 px-4 py-3.5">
      <span aria-hidden="true" className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-primary text-[11px] font-semibold tabular-nums text-primary-foreground">{index + 1}</span>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="whitespace-pre-wrap break-words text-sm leading-6">{pin.note}</p>
        <p className="break-words text-[13px] leading-5 text-muted-foreground"><span className="font-mono text-xs text-foreground">{pin.component || `<${pin.element}>`}</span>{pin.text && ` “${pin.text}”`}</p>
        <p className="break-all font-mono text-xs leading-5 text-muted-foreground">{pin.selector}</p>
      </div>
    </li>)}</ol>
  </section>;
}
