import { useState } from "react";
import { ErrorMessage } from "@/components/shared/PageState";
import { Select, SelectTrigger, SelectContent, SelectItem } from "@/components/ui/select";
import { useApiResource } from "@/hooks/use-api-resource";
import { apiRequest } from "@/lib/api";

/** Picks the GitHub check that decides whether a new test failed, then passed. */
export default function ProofCheck({ projectId, uid, value, reload }) {
  const { data, error: loadError } = useApiResource(`/pull-requests/${projectId}/checks`, uid);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const names = [...new Set([...(value ? [value] : []), ...(data?.checks || [])])];
  async function save(next) {
    setPending(true); setError("");
    try { await apiRequest(`/pull-requests/${projectId}/connection/check`, { uid, method: "PUT", body: { requiredCheck: next === "none" ? "" : next } }); reload(); }
    catch (error) { setError(error.message); }
    finally { setPending(false); }
  }
  return <div className="space-y-2 border-t border-border pt-4">
    <p id="proof-check" className="text-sm text-muted-foreground">Check that runs your tests</p>
    <Select value={value || "none"} onValueChange={save} disabled={pending || !names.length}>
      <SelectTrigger aria-labelledby="proof-check" className="h-10 w-full rounded-md bg-background sm:max-w-sm" />
      <SelectContent><SelectItem value="none">{names.length ? "None" : data ? "No checks found on GitHub" : "None"}</SelectItem>{names.map((name) => <SelectItem key={name} value={name}>{name}</SelectItem>)}</SelectContent>
    </Select>
    <p className="text-xs leading-5 text-muted-foreground">Fixes can then include a test that fails before the change and passes after it. The check has to run on push.</p>
    <ErrorMessage>{error || (!data && loadError)}</ErrorMessage>
  </div>;
}
