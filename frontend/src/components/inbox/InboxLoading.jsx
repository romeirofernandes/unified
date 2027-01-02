export function InboxRowsLoading() {
  return <div><p className="px-5 pt-4 pb-1.5 text-xs">This week</p>{[1, 2, 3, 4, 5].map((id) => <div key={id} className="space-y-1.5 px-5 py-3"><p className="text-[13px] leading-5">A few words from someone using the product.</p><p className="w-16 text-xs leading-4">3 days</p></div>)}</div>;
}
export default function InboxLoading() {
  return <div className="flex h-[640px] max-h-full overflow-hidden rounded-xl border border-border bg-card">
    <div className="w-full lg:w-[340px] lg:shrink-0 lg:border-e lg:border-border"><div className="flex h-12 items-center justify-around border-b border-border text-[13px]">{["Open", "Planned", "Fixed", "Declined"].map((label) => <span key={label}>{label}</span>)}</div><InboxRowsLoading /></div>
    <div className="hidden flex-1 flex-col justify-between lg:flex"><div className="space-y-2 px-8 pt-20"><p className="w-40 text-xs">What they were asked</p><p className="max-w-2xl font-heading text-2xl leading-[1.35] font-semibold">What the reporter wrote, in their own words.</p></div><div className="m-4 h-40 rounded-xl border border-border" /></div>
  </div>;
}
