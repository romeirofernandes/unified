import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Delete01Icon } from "@hugeicons/core-free-icons";
import FallbackAvatar from "@/components/fallback-avatar";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import FormField from "@/components/shared/FormField";
import IconButton from "@/components/shared/IconButton";
import PageHeader from "@/components/shared/PageHeader";
import { ErrorMessage, LoadError } from "@/components/shared/PageState";
import { Button } from "@/components/ui/button";
import { InputCopy } from "@/components/ui/input-copy";
import { Select, SelectTrigger, SelectContent, SelectItem } from "@/components/ui/select";
import { useApiResource } from "@/hooks/use-api-resource";
import { apiRequest } from "@/lib/api";
import { forgetProject } from "@/lib/resource-cache";

const roles = { owner: "Owner", editor: "Editor", viewer: "Viewer" };
const date = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });

function RoleSelect({ value, onChange, label, disabled, className }) {
  return <Select value={value} onValueChange={onChange} disabled={disabled}>
    <SelectTrigger aria-label={label} className={`h-10 rounded-lg bg-card ${className}`} />
    <SelectContent><SelectItem value="editor">Editor</SelectItem><SelectItem value="viewer">Viewer</SelectItem></SelectContent>
  </Select>;
}

export default function TeamSection({ project, uid, email }) {
  const path = `/members/${project._id}`;
  const navigate = useNavigate();
  const { data, error: loadError, reload, setData } = useApiResource(path, uid);
  const [address, setAddress] = useState("");
  const [role, setRole] = useState("editor");
  const [sent, setSent] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const owner = data?.role === "owner";

  async function run(name, action) {
    setPending(name); setError("");
    try { await action(); } catch (error) { setError(error.message); } finally { setPending(""); }
  }
  const invite = (event) => {
    event.preventDefault();
    void run("invite", async () => {
      const result = await apiRequest(`${path}/invites`, { uid, method: "POST", body: { email: address.trim(), role } });
      setData((previous) => ({ ...previous, invites: [result.invite, ...previous.invites.filter((item) => item._id !== result.invite._id)] }));
      setSent(result); setAddress("");
    });
  };
  const change = (member, next) => run(member.userId, async () => {
    await apiRequest(`${path}/${member.userId}`, { uid, method: "PATCH", body: { role: next } });
    setData((previous) => ({ ...previous, members: previous.members.map((item) => item.userId === member.userId ? { ...item, role: next } : item) }));
  });
  const withdraw = (item) => run(item._id, async () => {
    await apiRequest(`${path}/invites/${item._id}`, { uid, method: "DELETE" });
    setData((previous) => ({ ...previous, invites: previous.invites.filter((entry) => entry._id !== item._id) }));
    if (sent?.invite._id === item._id) setSent(null);
  });
  const remove = () => run("remove", async () => {
    await apiRequest(`${path}/${removing.userId}`, { uid, method: "DELETE" });
    if (removing.self) { forgetProject(project._id, uid, { quiet: true }); navigate("/dashboard", { replace: true }); return; }
    setData((previous) => ({ ...previous, members: previous.members.filter((item) => item.userId !== removing.userId) }));
    setRemoving(null);
  });

  return <>
    <PageHeader title="Team" description={owner ? "Editors can answer feedback and change the form. Viewers can only read, and don’t see reporters’ email addresses." : "Everyone with access to this project."} />
    <LoadError onRetry={reload}>{loadError}</LoadError>
    {owner && <form onSubmit={invite} className="space-y-4 rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 basis-64"><FormField label="Invite by email" type="email" required maxLength={254} autoComplete="off" value={address} onChange={(event) => setAddress(event.target.value)} placeholder="name@company.com" /></div>
        <RoleSelect label="Role for this invite" value={role} onChange={setRole} className="w-32" />
        <Button type="submit" className="h-10" loading={pending === "invite"} disabled={!address.trim() || !!pending}>Send invite</Button>
      </div>
      {sent && <div className="space-y-2"><InputCopy label="Invite link" value={sent.url} /><p role="status" className="text-[13px] leading-5 text-muted-foreground">{sent.emailed ? `Emailed to ${sent.invite.email}.` : `Email isn’t set up, so send this link to ${sent.invite.email} yourself.`} It works once, for that address, within 7 days.</p></div>}
    </form>}
    {!removing && <ErrorMessage>{error}</ErrorMessage>}
    {!data && !loadError && <div role="status" aria-label="Loading team" className="loading-hold"><div className="shimmer-block h-[130px] rounded-xl" /></div>}
    {data && <ul aria-label="People" className="divide-y divide-border rounded-xl border border-border bg-card">
      {data.members.map((member) => {
        const self = !!email && member.email?.toLowerCase() === email.toLowerCase();
        return <li key={member.userId} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3">
          <FallbackAvatar name={(member.name || member.email || member.userId).trim().toLowerCase()} size={32} />
          <div className="min-w-0 flex-1 basis-40"><p className="truncate text-sm font-medium">{member.name || member.email}{self && <span className="font-normal text-muted-foreground"> (you)</span>}</p>{member.name && <p className="truncate text-xs leading-5 text-muted-foreground">{member.email}</p>}</div>
          {owner && member.role !== "owner"
            ? <RoleSelect label={`Role for ${member.name || member.email}`} value={member.role} disabled={!!pending} onChange={(next) => change(member, next)} className="w-32" />
            : <span className="text-[13px] text-muted-foreground">{roles[member.role]}</span>}
          {owner && member.role !== "owner" && <IconButton icon={Delete01Icon} size="icon" variant="destructive-ghost" label={`Remove ${member.name || member.email}`} tooltip="Remove" disabled={!!pending} onClick={() => { setError(""); setRemoving(member); }} />}
          {self && !owner && <Button variant="destructive-ghost" disabled={!!pending} onClick={() => { setError(""); setRemoving({ ...member, self }); }}>Leave project</Button>}
        </li>;
      })}
      {data.invites.map((item) => <li key={item._id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3">
        <span aria-hidden="true" className="size-8 shrink-0 rounded-full border border-dashed border-input" />
        <div className="min-w-0 flex-1 basis-40"><p className="truncate text-sm">{item.email}</p><p className="text-xs leading-5 text-muted-foreground">Invited, expires {date.format(new Date(item.expiresAt))}</p></div>
        <span className="text-[13px] text-muted-foreground">{roles[item.role]}</span>
        <Button variant="ghost" loading={pending === item._id} disabled={!!pending} onClick={() => withdraw(item)}>Withdraw</Button>
      </li>)}
    </ul>}
    <ConfirmDialog open={!!removing} onClose={() => setRemoving(null)} onConfirm={remove} pending={pending === "remove"} error={error} title={removing?.self ? "Leave this project?" : "Remove this person?"} description={removing?.self ? "You’ll lose access until the owner invites you again." : `${removing?.name || removing?.email || "They"} will lose access straight away. Their past answers stay.`} confirmLabel={removing?.self ? "Leave project" : "Remove"} />
  </>;
}
