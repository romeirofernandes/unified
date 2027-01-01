export default function SettingsLayout() {
  return <div className="mx-auto w-full max-w-3xl space-y-10">
    <div className="flex items-center gap-4"><div className="size-14 rounded-full border border-border" /><div><p className="text-xl leading-7">Your account</p><p className="text-sm leading-6">person@example.com</p></div></div>
    {[["Account", ["Name", "Email", "Sign-in"]], ["Workspace", ["Theme", "Emails and channels"]]].map(([title, rows]) => <section key={title} className="space-y-3"><h2 className="text-sm">{title}</h2><div className="divide-y divide-border rounded-xl border border-border bg-card">{rows.map((row) => <div key={row} className="flex items-center justify-between px-5 py-5"><p className="text-sm">{row}</p><div className="h-8 w-40 rounded-lg border border-border" /></div>)}</div></section>)}
  </div>;
}
