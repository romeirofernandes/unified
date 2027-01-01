function Detail() {
  return <div className="space-y-8">
    <div className="space-y-2"><p className="text-[13px]">The issue being fixed</p><p className="text-2xl font-semibold">Ready for your review</p><p className="text-sm">What happened last, in a sentence or two.</p></div>
    <div className="grid grid-cols-6 justify-items-center">{[1, 2, 3, 4, 5, 6].map((step) => <div key={step} className="size-7 rounded-full border border-border" />)}</div>
    <div className="grid gap-10 sm:grid-cols-2"><div className="space-y-3"><p className="text-xs">What people said</p><p className="text-sm">A few words from someone who hit this problem.</p></div><div className="space-y-3"><p className="text-xs">Proof it works</p><p className="text-sm">The test passed after the fix</p></div></div>
  </div>;
}
export default function PullRequestLayout({ detail = false }) {
  if (detail) return <Detail />;
  return <div className="flex h-[560px] max-h-full overflow-hidden rounded-xl border border-border bg-card">
    <div className="w-full lg:w-[340px] lg:shrink-0 lg:border-e lg:border-border"><div className="flex h-12 items-center border-b border-border px-5"><p className="text-[13px]">owner/repository</p></div>{[1, 2, 3].map((id) => <div key={id} className="space-y-2 px-5 py-4"><p className="text-[13px] leading-5">The issue being fixed</p><p className="w-28 text-xs">Ready for review</p></div>)}</div>
    <div className="hidden flex-1 px-8 pt-20 lg:block"><Detail /></div>
  </div>;
}
