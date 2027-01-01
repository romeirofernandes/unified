import { SkeletonBox } from "skullet/react";

export default function ProjectLayout() {
  return <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">{[1, 2, 3].map((id) => <article key={id} className="flex min-h-36 min-w-0 flex-col rounded-xl border border-border bg-card p-4">
    <h2 className="text-[15px] leading-6">Customer feedback</h2><p className="mt-1 max-w-xs text-[13px] leading-5">Feedback from the people using your product.</p>
    <div className="mt-auto flex min-h-11 items-end justify-between pt-3"><p className="pb-1 text-xs">12 responses</p><div className="flex gap-2"><SkeletonBox width={24} height={24} radius={6} /><SkeletonBox width={24} height={24} radius={6} /></div></div>
  </article>)}</div>;
}
