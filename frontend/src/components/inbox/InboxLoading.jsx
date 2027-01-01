export function InboxPanesLoading() {
  return <div className="flex h-[560px] max-h-full overflow-hidden rounded-xl border border-border bg-card">
    <div className="w-full lg:w-[340px] lg:shrink-0 lg:border-e lg:border-border">{[1, 2, 3, 4, 5].map((id) => <div key={id} className="space-y-2 border-b border-border px-5 py-4"><p className="text-[13px] leading-5">A few words from someone using the product.</p><p className="w-16 text-xs">12 Nov</p></div>)}</div>
    <div className="hidden flex-1 space-y-8 px-8 pt-[88px] lg:block"><p className="max-w-2xl font-heading text-2xl leading-[1.4] font-semibold">What the reporter wrote, in their own words.</p><p className="w-24 text-xs">Owner</p><div className="h-10 max-w-xs rounded-md border border-border" /><p className="w-24 text-xs">Note</p><div className="h-24 max-w-2xl rounded-md border border-border" /></div>
  </div>;
}
export default function InboxLoading() {
  return <div className="space-y-5"><div className="flex h-11 items-center gap-6 text-sm">{["Open", "Planned", "Fixed", "Declined"].map((label) => <span key={label}>{label}</span>)}</div><InboxPanesLoading /></div>;
}
