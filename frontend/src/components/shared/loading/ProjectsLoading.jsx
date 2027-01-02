export default function ProjectLayout() {
  return <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">{[1, 2, 3].map((id) => <article key={id} className="min-w-0 overflow-hidden rounded-xl border border-border bg-card">
    <div className="h-40 border-b border-border px-6 pt-6"><div className="mx-auto h-full max-w-[250px] space-y-3 rounded-t-xl border border-b-0 border-border p-4 text-[10px]"><p>What could we improve?</p><p>How easy was it?</p></div></div>
    <div className="p-4"><h2 className="text-[15px] leading-6">Customer feedback</h2><p className="mt-0.5 text-[13px] leading-5">Waiting for an answer</p><div className="mt-4 h-1 rounded-full border border-border" /><p className="mt-2 w-28 text-xs leading-4">3 of 9 answered</p></div>
  </article>)}</div>;
}
