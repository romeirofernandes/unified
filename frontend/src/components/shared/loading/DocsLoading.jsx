const groups = [["Get started", ["Create a project", "Set up the SDK", "Or set it up by hand", "Configure the widget", "Connect your own form", "Troubleshoot setup"]], ["Use it", ["Read the conversation", "Answer every response", "Turn feedback into work", "Show what changed"]]];
export default function DocsLayout() {
  return <div className="flex h-[640px] max-h-full overflow-hidden rounded-xl border border-border bg-card">
    <div className="hidden w-[280px] shrink-0 border-e border-border lg:block">{groups.map(([label, rows]) => <div key={label}><p className="px-5 pt-4 pb-1.5 text-xs">{label}</p>{rows.map((row) => <p key={row} className="flex h-10 items-center px-5 text-[13px]">{row}</p>)}</div>)}</div>
    <div className="min-w-0 flex-1 space-y-8 p-5 lg:p-8"><div className="space-y-2"><p className="text-2xl leading-8 font-semibold">Create a project</p><p className="max-w-2xl text-sm leading-6">What this part is for, in a sentence or two.</p></div>{[1, 2, 3].map((id) => <div key={id} className="max-w-2xl space-y-1"><p className="w-40 text-sm">One thing to know</p><p className="text-sm leading-6">A short explanation of it.</p></div>)}</div>
  </div>;
}
