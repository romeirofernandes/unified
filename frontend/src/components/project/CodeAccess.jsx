import { useState } from "react";
import { Delete01Icon } from "@hugeicons/core-free-icons";
import CodeBlock from "@/components/shared/CodeBlock";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import FormField from "@/components/shared/FormField";
import IconButton from "@/components/shared/IconButton";
import { ErrorMessage, LoadError } from "@/components/shared/PageState";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/motion/checkbox";
import { InputCopy } from "@/components/ui/input-copy";
import { useApiResource } from "@/hooks/use-api-resource";
import { apiRequest } from "@/lib/api";

const date = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" });
const mcpUrl = `${(import.meta.env.VITE_BACKEND_URL || "http://localhost:8000").replace(/\/$/, "")}/api/mcp`;

export default function CodeAccess({ project, uid, intro = true }) {
  const path = `/tokens/${project._id}`;
  const { data, error: loadError, reload, setData } = useApiResource(path, uid);
  const [name, setName] = useState("");
  const [write, setWrite] = useState(true);
  const [created, setCreated] = useState(null);
  const [revoking, setRevoking] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const tokens = data?.tokens || [];

  async function run(action) {
    setPending(true); setError("");
    try { await action(); } catch (error) { setError(error.message); } finally { setPending(false); }
  }
  const create = (event) => {
    event.preventDefault();
    void run(async () => {
      const result = await apiRequest(path, { uid, method: "POST", body: { name: name.trim(), scope: write ? "write" : "read" } });
      setData((previous) => ({ tokens: [result.token, ...(previous?.tokens || [])] }));
      setCreated(result); setName("");
    });
  };
  const revoke = () => run(async () => {
    await apiRequest(`${path}/${revoking._id}`, { uid, method: "DELETE" });
    setData((previous) => ({ tokens: previous.tokens.filter((token) => token._id !== revoking._id) }));
    if (created?.token._id === revoking._id) setCreated(null);
    setRevoking(null);
  });
  const config = JSON.stringify({ mcpServers: { unified: { type: "http", url: mcpUrl, headers: { Authorization: `Bearer ${created?.secret || "YOUR_TOKEN"}` } } } }, null, 2);

  return <div className="space-y-5">
    {intro && <p className="max-w-2xl text-pretty text-sm leading-6 text-muted-foreground">Read this project’s feedback from your code editor and suggest answers as you fix things. Suggestions wait in the inbox until someone accepts them.</p>}
    <form onSubmit={create} className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 basis-56"><FormField label="Token name" maxLength={80} autoComplete="off" value={name} onChange={(event) => setName(event.target.value)} placeholder="My editor" /></div>
        <Button type="submit" variant="secondary" className="h-10" loading={pending && !revoking} disabled={!name.trim() || pending}>Create token</Button>
      </div>
      <Checkbox checked={write} onCheckedChange={setWrite} label="Can suggest answers" />
    </form>
    {!revoking && <ErrorMessage>{error}</ErrorMessage>}
    {created && <div className="space-y-2 rounded-lg border border-border bg-background p-4"><InputCopy label={created.token.name} value={created.secret} /><p className="text-[13px] leading-5 text-muted-foreground">Copy it now. It won’t be shown again.</p></div>}
    <LoadError onRetry={reload}>{loadError}</LoadError>
    {tokens.length > 0 && <ul aria-label="Tokens" className="divide-y divide-border border-y border-border">{tokens.map((token) => <li key={token._id} className="flex items-center gap-3 py-2.5">
      <div className="min-w-0 flex-1"><p className="truncate text-sm">{token.name}</p><p className="text-xs leading-5 text-muted-foreground">{token.scope === "write" ? "Reads and suggests" : "Reads only"}. {token.lastUsedAt ? `Last used ${date.format(new Date(token.lastUsedAt))}` : "Never used"}</p></div>
      <IconButton icon={Delete01Icon} variant="destructive-ghost" label={`Revoke ${token.name}`} tooltip="Revoke" onClick={() => { setError(""); setRevoking(token); }} />
    </li>)}</ul>}
    <CodeBlock label="Editor setup" language="json" code={config} />
    <ConfirmDialog open={!!revoking} onClose={() => setRevoking(null)} onConfirm={revoke} pending={pending} error={error} title="Revoke this token?" description={`Anything using “${revoking?.name || ""}” stops working straight away.`} confirmLabel="Revoke token" />
  </div>;
}
