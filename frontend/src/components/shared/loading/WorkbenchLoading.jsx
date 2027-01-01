import { raisedCardSurface } from "@/components/ui/cardStyles";

export default function WorkbenchLayout() {
  return <div className="grid min-h-80 items-start gap-4 lg:grid-cols-3">{["To do", "In progress", "Done"].map(stage => <section key={stage} className={raisedCardSurface}><h2 className="flex h-12 items-center px-4 text-sm font-medium">{stage}</h2><div className="space-y-2 px-2 pb-2">{[1, 2].map(id => <article key={id} className="space-y-1.5 rounded-lg border border-border bg-background p-4"><h3 className="text-sm">Customer feedback issue</h3><p className="text-[13px]">Details of the next improvement to make.</p></article>)}</div></section>)}</div>;
}
