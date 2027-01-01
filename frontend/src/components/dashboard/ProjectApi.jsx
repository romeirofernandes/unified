import ConfirmDialog from "@/components/shared/ConfirmDialog";
import IconButton from "@/components/shared/IconButton";
import { Delete01Icon } from "@hugeicons/core-free-icons";
import ToastNotice from "@/components/shared/ToastNotice";
import { ErrorMessage } from "@/components/shared/PageState";
import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { InputCopy } from "@/components/ui/input-copy";
import CodeBlock from "@/components/shared/CodeBlock";

export default function ProjectApi({ project, uid }) {
  const [confirming, setConfirming] = useState(false);
  const [toast, setToast] = useState("");
  const dismissToast = useCallback(() => setToast(""), []);
  const [hasKey, setHasKey] = useState(false);
  const [key, setKey] = useState("");
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    apiRequest(`/projects/${project._id}/submission-key`, { uid, signal: controller.signal })
      .then((data) => { setKey(data.key); setHasKey(!!data.key || !!data.legacy); if (data.legacy) setMessage("This older key cannot be recovered. Replace it once to make the new key available here anytime."); })
      .catch((error) => { if (!controller.signal.aborted) setMessage(error.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [project._id, uid]);
  async function changeKey(revoke = false) {
    setPending(true); setMessage("");
    try {
      const data = await apiRequest(`/projects/${project._id}/submission-key`, { uid, method: revoke ? "DELETE" : "POST" });
      setKey(data.key || "");
      setHasKey(!revoke);
      setConfirming(false);
      setToast(revoke ? "Key revoked. Requests using it will be rejected." : "Submission key saved. You can copy it here anytime.");
    } catch (error) { setMessage(error.message); }
    finally { setPending(false); }
  }
  const endpoint = `${(import.meta.env.VITE_BACKEND_URL || "http://localhost:8000").replace(/\/$/, "")}/api/submissions/${project._id}`;
  const answers = Object.fromEntries((project.fields || []).map((field) => [field._id, field.type === "slider" ? (field.config?.min ?? 0) : field.type === "mcq" ? field.options?.[0]?.value : field.type === "email" ? "person@example.com" : field.type === "date" ? "2026-11-07" : "Your answer"]));
  return <div className="space-y-5">
    <div className="space-y-1">
      <h3 className="text-sm">Connect your own form</h3>
      <p className="text-pretty text-[13px] leading-5 text-muted-foreground">Send answers to this endpoint from your server. The key can only submit responses.</p>
    </div>
    {loading ? <div role="status" aria-label="Loading submission key" className="loading-hold"><div className="shimmer-block h-[62px] rounded-lg" /></div>
      : <div className="flex min-h-[62px] flex-wrap items-end gap-2">
        {key && <InputCopy label="Submission key" className="min-w-0 flex-1 basis-64" value={key} />}
        <Button variant={hasKey ? "secondary" : "primary"} loading={pending && !confirming} disabled={pending} onClick={() => changeKey()}>{hasKey ? "Replace key" : "Create key"}</Button>
        {hasKey && <IconButton icon={Delete01Icon} size="icon" variant="destructive-ghost" label="Revoke submission key" tooltip="Revoke key" disabled={pending} onClick={() => { setMessage(""); setConfirming(true); }} />}
      </div>}
    {!confirming && <ErrorMessage>{message}</ErrorMessage>}
    <ConfirmDialog open={confirming} onClose={() => setConfirming(false)} onConfirm={() => changeKey(true)} pending={pending} error={message} title="Revoke submission key?" description="Forms using this key will stop sending feedback. You can create a new key and update your integration afterward." confirmLabel="Revoke key" />
    <ToastNotice message={toast} onClose={dismissToast} />
    <CodeBlock label="Server · JavaScript" code={`const response = await fetch(${JSON.stringify(endpoint)}, {\n  method: "POST",\n  headers: {\n    "Content-Type": "application/json",\n    "Authorization": "Bearer YOUR_SUBMISSION_KEY"\n  },\n  body: JSON.stringify({ formAnswers: ${JSON.stringify(answers, null, 2)} })\n});\nif (!response.ok) throw new Error("Feedback could not be sent");`} />
    <p className="text-pretty text-[13px] leading-5 text-muted-foreground">Answer keys are the question IDs shown above. Required questions must be answered.</p>
  </div>;
}
