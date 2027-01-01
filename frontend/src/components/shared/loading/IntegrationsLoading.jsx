function Row({ name }) {
  return <div className="flex items-center gap-3 px-5 py-2.5"><div className="size-9 shrink-0 rounded-lg border border-border" /><div><p className="text-[13px] leading-5">{name}</p><p className="text-xs leading-4">Not connected</p></div></div>;
}
export default function IntegrationLayout() {
  return <div className="flex h-[560px] max-h-full overflow-hidden rounded-xl border border-border bg-card">
    <div className="w-full lg:w-[300px] lg:shrink-0 lg:border-e lg:border-border">
      <p className="px-5 pt-4 pb-1.5 text-xs">When feedback arrives</p>{["Slack", "Discord", "Email", "Webhook"].map((name) => <Row key={name} name={name} />)}
      <p className="px-5 pt-4 pb-1.5 text-xs">Once a week</p><Row name="Weekly recap" />
    </div>
    <div className="hidden flex-1 space-y-8 p-8 lg:block">
      <div className="flex gap-4"><div className="size-12 shrink-0 rounded-lg border border-border" /><div><p className="text-2xl leading-8 font-semibold">Slack</p><p className="mt-1 text-sm leading-6">Posts a summary of new feedback to a channel.</p></div></div>
      <div className="max-w-sm space-y-3"><p className="text-sm">Delivery</p><p className="text-sm">Send digests</p><p className="text-sm">How often</p></div>
    </div>
  </div>;
}
