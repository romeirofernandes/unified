export default function ResponseLayout() {
  return <div className="space-y-7">
    <section className="rounded-xl border border-border bg-card"><div className="border-b border-border px-6 py-4"><h2 className="text-base">Feedback summary</h2><p className="mt-2 text-xs">This summary updates when new responses arrive.</p></div><div className="grid gap-10 p-6 xl:grid-cols-[0.8fr_1.2fr]"><div><p className="text-xs">Overview</p><p className="mt-4 text-sm leading-7">An overview of your customer conversations, their experiences and the patterns across their feedback.</p></div><div><p className="text-xs">What to address</p>{[1, 2, 3].map((id) => <p key={id} className="mt-3 text-sm leading-6">A recurring request from your customers.</p>)}</div></div></section>
    <div className="flex flex-col justify-between gap-4 sm:flex-row"><input className="h-10 w-full max-w-md rounded-md border border-border" placeholder="Search people or answers…" /><button className="h-10 w-36 rounded-md border border-border">Newest first</button></div>
    <div className="grid items-start gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
      <div className="space-y-4 rounded-xl border border-border bg-card p-5 text-sm max-lg:hidden"><p>Issues</p>{[1, 2, 3].map((id) => <p key={id}>A recurring request</p>)}</div>
      <div className="space-y-3">{[1, 2, 3].map((id) => <div key={id} className="space-y-3 rounded-xl border border-border bg-card p-5"><div className="flex items-center gap-3"><div className="size-7 rounded-full border border-border" /><p className="text-sm">person@example.com</p></div><p className="text-[15px] leading-7">A customer’s feedback on the product, in their own words.</p><p className="text-[13px]">How easy was it? 5</p></div>)}</div>
    </div>
  </div>;
}
