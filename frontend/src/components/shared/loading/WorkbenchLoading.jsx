export default function WorkbenchLayout() {
  return <div className="-mx-4 grid min-h-80 lg:grid-cols-3">{["To do", "In progress", "Done"].map(stage => <section key={stage} className="border-border px-4 lg:not-first:border-s"><h2 className="flex h-9 items-center text-sm font-medium">{stage}</h2><div className="space-y-2.5 pt-2">{[1, 2].map(id => <article key={id} className="space-y-1.5 rounded-xl border border-border bg-card p-4"><h3 className="text-sm">Customer feedback issue</h3><p className="text-[13px]">Details of the next improvement to make.</p></article>)}</div></section>)}</div>;
}
