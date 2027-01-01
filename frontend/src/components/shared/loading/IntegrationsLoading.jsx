function Card({ name }) {
  return <div className="rounded-xl border border-border bg-card p-5"><div className="flex items-center justify-between"><div className="size-10 rounded-lg border border-border" /><div className="h-10 w-24 rounded-lg border border-border" /></div><p className="mt-3 text-[15px] leading-6">{name}</p><p className="text-[13px] leading-5">Send feedback where your team works.</p></div>;
}
export default function IntegrationLayout() {
  return <div className="@container space-y-8">
    <Card name="Weekly recap" />
    <section className="space-y-3"><h2 className="text-sm">Where feedback goes</h2><div className="grid gap-4 @4xl:grid-cols-3">{["Slack", "Discord", "Email"].map((name) => <Card key={name} name={name} />)}</div></section>
  </div>;
}
