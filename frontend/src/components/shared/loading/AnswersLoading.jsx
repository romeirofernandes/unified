export default function AnswersLayout() {
  return <div className="divide-y divide-border rounded-xl border border-border bg-card">{[1, 2, 3, 4].map((id) => <div key={id} className="grid gap-x-8 gap-y-3 px-5 py-5 md:grid-cols-2"><p className="text-sm leading-6">A few words from someone using the product.</p><div className="space-y-1.5"><p className="w-40 text-sm">Fixed by someone</p><p className="text-sm leading-6">The note they were given in reply.</p></div></div>)}</div>;
}
