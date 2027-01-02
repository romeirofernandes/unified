export function AnswerRowsLoading() {
  return <div><p className="border-b border-border px-5 py-2.5 text-xs leading-4 lg:px-8">January 2027</p>{[1, 2, 3, 4, 5].map((id) => <div key={id} className="grid gap-x-10 gap-y-3 border-b border-border px-5 py-4 md:grid-cols-2 lg:px-8"><p className="text-sm leading-6">A few words from someone using the product.</p><div className="space-y-1"><p className="text-sm leading-6">The note they were given in reply.</p><p className="w-40 text-xs leading-5">Fixed by someone</p></div></div>)}</div>;
}
export default function AnswersLayout() {
  return <div className="flex h-[640px] max-h-full overflow-hidden rounded-xl border border-border bg-card">
    <div className="hidden w-[260px] shrink-0 border-e border-border lg:block">{[["What you said", ["All answers", "Planned", "Fixed", "Declined"]], ["Did it hold up", ["Overdue", "Waiting to hear back", "Confirmed by them"]]].map(([label, rows]) => <div key={label}><p className="px-5 pt-4 pb-1.5 text-xs">{label}</p>{rows.map((row) => <p key={row} className="flex h-10 items-center px-5 text-[13px]">{row}</p>)}</div>)}</div>
    <div className="min-w-0 flex-1"><p className="flex h-12 items-center border-b border-border px-5 text-sm lg:px-8">Search feedback and notes</p><AnswerRowsLoading /></div>
  </div>;
}
