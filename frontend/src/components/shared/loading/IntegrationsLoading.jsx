function Row({ name }) {
  return <div className="flex items-center gap-4 rounded-xl border border-border bg-card p-5"><div className="size-10 rounded-lg border border-border" /><div className="flex-1"><p className="text-[15px] leading-6">{name}</p><p className="text-[13px] leading-5">Send feedback where your team works.</p></div><div className="h-10 w-24 rounded-lg border border-border" /></div>;
}
export default function IntegrationLayout() {
  return <div className="mx-auto w-full max-w-3xl space-y-10">
    <Row name="Weekly recap" />
    <section className="space-y-3"><h2 className="text-sm">Where feedback goes</h2>{["Slack", "Discord", "Email"].map((name) => <Row key={name} name={name} />)}</section>
  </div>;
}
