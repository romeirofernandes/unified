import { useState } from "react";
import { Delete01Icon, PencilEdit01Icon } from "@hugeicons/core-free-icons";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import CopyButton from "@/components/shared/CopyButton";
import FormField, { controlClass } from "@/components/shared/FormField";
import IconButton from "@/components/shared/IconButton";
import PageHeader from "@/components/shared/PageHeader";
import { ErrorMessage, LoadError } from "@/components/shared/PageState";
import { LabelledSelect, useAction } from "@/components/integrations/parts";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/motion/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useApiResource } from "@/hooks/use-api-resource";
import { apiRequest } from "@/lib/api";
import { dayFormat } from "@/lib/duration";

const states = { planned: "Planned", in_progress: "In progress", shipped: "Shipped" };
const replace = (list, item) => list.some((entry) => entry._id === item._id) ? list.map((entry) => entry._id === item._id ? item : entry) : [item, ...list];

function PageSettings({ settings, path, uid, onSaved }) {
  const [form, setForm] = useState({ slug: settings.slug || "", tagline: settings.tagline || "" });
  const { pending, error, run } = useAction();
  const url = `${window.location.origin}/p/${settings.slug}`;
  const save = (change) => run("save", async () => {
    const { enabled, changelog, board } = settings;
    const next = await apiRequest(`${path}/settings`, { uid, method: "PUT", body: { enabled, changelog, board, slug: form.slug.trim(), tagline: form.tagline.trim(), ...change } });
    onSaved(next); setForm({ slug: next.slug || "", tagline: next.tagline || "" });
  });
  const changed = form.slug.trim() !== (settings.slug || "") || form.tagline.trim() !== (settings.tagline || "");
  return <section aria-label="Page settings" className="divide-y divide-border rounded-xl border border-border bg-card">
    <div className="flex flex-wrap items-center justify-between gap-4 p-5">
      <div className="min-w-0 flex-1 basis-60">
        <p className="flex items-center gap-2 text-[15px] leading-6 font-semibold"><span aria-hidden="true" className={`size-1.5 rounded-full ${settings.enabled ? "bg-success" : "bg-muted-foreground/50"}`} />{settings.enabled ? "Your page is live" : "Your page is off"}</p>
        {settings.enabled ? <a href={url} target="_blank" rel="noreferrer" className="break-all text-[13px] leading-5 text-muted-foreground underline underline-offset-4 hover:text-foreground">{url.replace(/^https?:\/\//, "")}</a> : <p className="text-[13px] leading-5 text-muted-foreground">Nobody outside your team can see any of this yet.</p>}
      </div>
      <div className="flex gap-2">{settings.enabled && <CopyButton value={url} label="link" />}<Button variant={settings.enabled ? "secondary" : "primary"} loading={pending === "save"} disabled={!form.slug.trim()} onClick={() => save({ enabled: !settings.enabled })}>{settings.enabled ? "Take it offline" : "Put it online"}</Button></div>
    </div>
    <form onSubmit={(event) => { event.preventDefault(); void save({}); }} className="space-y-4 p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Address" required minLength={3} maxLength={48} autoComplete="off" spellCheck={false} value={form.slug} disabled={!!pending} onChange={(event) => setForm((value) => ({ ...value, slug: event.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-") }))} />
        <FormField label="Short intro (optional)" maxLength={160} value={form.tagline} disabled={!!pending} onChange={(event) => setForm((value) => ({ ...value, tagline: event.target.value }))} placeholder="What we’ve fixed, and what’s next." />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap gap-x-6 gap-y-3">
          <Checkbox label="Show what’s new" checked={settings.changelog} disabled={!!pending} onCheckedChange={(changelog) => save({ changelog })} />
          <Checkbox label="Show planned work and votes" checked={settings.board} disabled={!!pending} onCheckedChange={(board) => save({ board })} />
        </div>
        {changed && <Button type="submit" loading={pending === "save"}>Save</Button>}
      </div>
      <ErrorMessage>{error}</ErrorMessage>
    </form>
  </section>;
}

function EntryDialog({ entry, onClose, onSave }) {
  const [form, setForm] = useState({ title: entry.title || "", body: entry.body || "", quotes: entry.quotes || [] });
  const { pending, error, run } = useAction();
  const save = (status) => run(status, () => onSave({ ...form, title: form.title.trim(), body: form.body.trim(), quotes: form.quotes.map((quote) => quote.trim()).filter(Boolean), issueId: entry.issueId || null, status }));
  const setQuote = (index, value) => setForm((previous) => ({ ...previous, quotes: previous.quotes.map((quote, i) => i === index ? value : quote) }));
  const published = entry.status === "published";
  return <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose(); }}>
    <DialogContent size="lg" showCloseButton={!pending} className="max-h-[calc(100dvh-2rem)] overflow-y-auto text-foreground">
      <DialogHeader><DialogTitle>{entry._id ? "Edit update" : "Write an update"}</DialogTitle><DialogDescription>Say what changed, in the words your users would use.</DialogDescription></DialogHeader>
      <div className="mt-5 space-y-5">
        <FormField label="Title" required maxLength={160} value={form.title} onChange={(event) => setForm((value) => ({ ...value, title: event.target.value }))} placeholder="You can export from your phone" />
        <FormField as="textarea" label="Details (optional)" rows={4} maxLength={4000} value={form.body} onChange={(event) => setForm((value) => ({ ...value, body: event.target.value }))} />
        {form.quotes.length > 0 && <fieldset className="space-y-2.5">
          <legend className="text-[13px] leading-5">The feedback behind it</legend>
          <p className="text-[13px] leading-5 text-muted-foreground">Shown without names. Check each one for anything private before you publish.</p>
          {form.quotes.map((quote, index) => <div key={index} className="flex items-start gap-2"><textarea aria-label={`Quote ${index + 1}`} rows={2} maxLength={200} value={quote} onChange={(event) => setQuote(index, event.target.value)} className={`${controlClass} h-auto py-2 leading-6`} /><IconButton icon={Delete01Icon} size="icon" variant="destructive-ghost" label={`Remove quote ${index + 1}`} tooltip="Remove" onClick={() => setForm((previous) => ({ ...previous, quotes: previous.quotes.filter((_, i) => i !== index) }))} /></div>)}
        </fieldset>}
        <ErrorMessage>{error}</ErrorMessage>
      </div>
      <DialogFooter>
        <Button variant="ghost" loading={pending === "draft"} disabled={!!pending || !form.title.trim()} onClick={() => save("draft")}>{published ? "Unpublish" : "Save draft"}</Button>
        <Button loading={pending === "published"} disabled={!!pending || !form.title.trim()} onClick={() => save("published")}>{published ? "Save" : "Publish"}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}

function ItemDialog({ item, onClose, onSave }) {
  const [form, setForm] = useState({ title: item.title || "", description: item.description || "", state: item.state || "planned", hidden: item.hidden || false });
  const { pending, error, run } = useAction();
  return <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose(); }}>
    <DialogContent size="lg" showCloseButton={!pending} className="max-h-[calc(100dvh-2rem)] overflow-y-auto text-foreground">
      <DialogHeader><DialogTitle>{item._id ? "Edit planned work" : "Add planned work"}</DialogTitle><DialogDescription>People can vote for it on your page.</DialogDescription></DialogHeader>
      <form className="mt-5 space-y-5" onSubmit={(event) => { event.preventDefault(); void run("save", () => onSave({ ...form, title: form.title.trim(), description: form.description.trim(), issueId: item.issueId || null })); }}>
        <FormField label="Title" required maxLength={160} value={form.title} onChange={(event) => setForm((value) => ({ ...value, title: event.target.value }))} />
        <FormField as="textarea" label="Details (optional)" rows={3} maxLength={2000} value={form.description} onChange={(event) => setForm((value) => ({ ...value, description: event.target.value }))} />
        <LabelledSelect label="Progress" value={form.state} disabled={!!item.issueId} onChange={(state) => setForm((value) => ({ ...value, state }))} options={Object.entries(states).map(([value, label]) => ({ value, label }))} />
        {item.issueId && <p className="-mt-3 text-[13px] leading-5 text-muted-foreground">This follows its issue in the workbench.</p>}
        <Checkbox label="Hide from the page" checked={form.hidden} onCheckedChange={(hidden) => setForm((value) => ({ ...value, hidden }))} />
        <ErrorMessage>{error}</ErrorMessage>
        <DialogFooter><Button variant="ghost" disabled={!!pending} onClick={onClose}>Cancel</Button><Button type="submit" loading={!!pending} disabled={!form.title.trim()}>{item._id ? "Save" : "Add"}</Button></DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}

function List({ title, action, onAdd, canEdit, suggestions, onUse, useLabel, empty, children }) {
  const count = children.length;
  return <section aria-label={title} className="min-w-0 space-y-3">
    <div className="flex min-h-10 items-center justify-between gap-3"><h2 className="text-[15px] font-semibold">{title}</h2>{canEdit && <Button variant="secondary" onClick={onAdd}>{action}</Button>}</div>
    {count > 0 ? <ul className="divide-y divide-border rounded-xl border border-border bg-card">{children}</ul> : <p className="rounded-xl border border-border bg-card px-5 py-8 text-center text-sm text-pretty text-muted-foreground">{empty}</p>}
    {canEdit && suggestions.length > 0 && <div className="space-y-2 pt-1">
      <p className="text-[13px] leading-5 text-muted-foreground">From your workbench. Only your team sees these.</p>
      <ul className="divide-y divide-dashed divide-border rounded-xl border border-dashed border-input">{suggestions.slice(0, 5).map((item) => <li key={item.issueId} className="flex items-center gap-3 py-2 ps-5 pe-2"><p className="min-w-0 flex-1 truncate text-sm">{item.title}</p><Button variant="ghost" size="compact" aria-label={`${useLabel}: ${item.title}`} onClick={() => onUse(item)}>{useLabel}</Button></li>)}</ul>
    </div>}
  </section>;
}

function Row({ title, meta, canEdit, onEdit, onDelete }) {
  return <li className="flex items-center gap-2 py-3 ps-5 pe-2">
    <div className="min-w-0 flex-1"><p className="break-words text-sm leading-6 font-medium">{title}</p><p className="text-[13px] leading-5 text-muted-foreground">{meta}</p></div>
    {canEdit && <><IconButton icon={PencilEdit01Icon} size="icon" label={`Edit ${title}`} tooltip="Edit" onClick={onEdit} /><IconButton icon={Delete01Icon} size="icon" variant="destructive-ghost" label={`Delete ${title}`} tooltip="Delete" onClick={onDelete} /></>}
  </li>;
}

/** What the outside world sees: fixes next to the feedback behind them, and planned work to vote on. */
export default function PublicSection({ project, uid }) {
  const path = `/public-page/${project._id}`;
  const { data, error: loadError, reload, setData } = useApiResource(path, uid);
  const [open, setOpen] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const { pending, error, setError, run } = useAction();
  const canEdit = project.role !== "viewer";
  const owner = !project.role || project.role === "owner";
  const save = (kind) => async (body) => {
    const current = open.value;
    const saved = await apiRequest(`${path}/${kind}${current._id ? `/${current._id}` : ""}`, { uid, method: current._id ? "PATCH" : "POST", body });
    setData((previous) => ({ ...previous, [kind]: replace(previous[kind], saved), suggestions: { ...previous.suggestions, [kind]: previous.suggestions[kind].filter((item) => item.issueId !== saved.issueId) } }));
    setOpen(null);
  };
  const remove = async () => {
    const { kind, value } = deleting;
    const done = await run("delete", async () => {
      await apiRequest(`${path}/${kind}/${value._id}`, { uid, method: "DELETE" });
      setData((previous) => ({ ...previous, [kind]: previous[kind].filter((item) => item._id !== value._id) }));
    });
    // The issue behind it can be suggested again.
    if (done) { setDeleting(null); reload(); }
  };
  const ask = (kind, value) => { setError(""); setDeleting({ kind, value }); };
  return <>
    <PageHeader title="Public page" description="Show people what their feedback changed, and let them vote on what’s next." />
    <LoadError onRetry={reload}>{loadError}</LoadError>
    {!data && !loadError && <div role="status" aria-label="Loading your public page" className="loading-hold"><div className="shimmer-block h-72 rounded-xl" /></div>}
    {data && <>
      {owner && <PageSettings settings={data.settings} path={path} uid={uid} onSaved={(settings) => setData((previous) => ({ ...previous, settings }))} />}
      <div className="grid items-start gap-8 lg:grid-cols-2">
        <List title="What’s new" action="Write an update" canEdit={canEdit} onAdd={() => setOpen({ kind: "entries", value: {} })} suggestions={data.suggestions.entries} useLabel="Write it up" onUse={(item) => setOpen({ kind: "entries", value: { issueId: item.issueId, title: item.title, body: "", quotes: item.quotes } })} empty="Ship something, then tell people about it here.">
          {data.entries.map((entry) => <Row key={entry._id} title={entry.title} meta={[entry.status === "draft" ? "Draft" : `Published ${dayFormat.format(new Date(entry.publishedAt))}`, entry.quotes.length && `${entry.quotes.length} ${entry.quotes.length === 1 ? "quote" : "quotes"}`].filter(Boolean).join(", ")} canEdit={canEdit} onEdit={() => setOpen({ kind: "entries", value: entry })} onDelete={() => ask("entries", entry)} />)}
        </List>
        <List title="Planned work" action="Add planned work" canEdit={canEdit} onAdd={() => setOpen({ kind: "items", value: {} })} suggestions={data.suggestions.items} useLabel="Add" onUse={(item) => setOpen({ kind: "items", value: { issueId: item.issueId, title: item.title, state: item.state } })} empty="Add something you plan to do and let people vote for it.">
          {data.items.map((item) => <Row key={item._id} title={item.title} meta={[`${item.votes} ${item.votes === 1 ? "vote" : "votes"}`, states[item.state], item.hidden && "Hidden"].filter(Boolean).join(", ")} canEdit={canEdit} onEdit={() => setOpen({ kind: "items", value: item })} onDelete={() => ask("items", item)} />)}
        </List>
      </div>
    </>}
    {open?.kind === "entries" && <EntryDialog entry={open.value} onClose={() => setOpen(null)} onSave={save("entries")} />}
    {open?.kind === "items" && <ItemDialog item={open.value} onClose={() => setOpen(null)} onSave={save("items")} />}
    <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} onConfirm={remove} pending={!!pending} error={error} title={deleting?.kind === "items" ? "Delete this planned work?" : "Delete this update?"} description={deleting?.kind === "items" ? "It disappears from your page along with its votes." : "It disappears from your page straight away."} confirmLabel="Delete" />
  </>;
}
