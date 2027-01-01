import { useCallback, useState } from "react";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import { ErrorMessage } from "@/components/shared/PageState";
import ToastNotice from "@/components/shared/ToastNotice";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/components/ui/select";
import { apiRequest } from "@/lib/api";
import { forgetProject } from "@/lib/resource-cache";

const periods = { keep: "Keep until I delete them", 30: "After 30 days", 90: "After 90 days", 180: "After 6 months", 365: "After 1 year", 730: "After 2 years" };
const count = (number) => `${number.toLocaleString()} ${number === 1 ? "response" : "responses"}`;

function warning({ responses, waiting }) {
  const unanswered = !waiting ? "" : waiting === responses ? (responses === 1 ? " It hasn’t been answered yet." : " None of them have been answered yet.") : ` ${waiting.toLocaleString()} of them ${waiting === 1 ? "hasn’t" : "haven’t"} been answered yet.`;
  return `This deletes ${count(responses)} now, with any screenshots and quotes.${unanswered} After that, each response is deleted when it reaches this age, answered or not. This can’t be undone.`;
}

export default function Retention({ project, uid, onSaved }) {
  const [choice, setChoice] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const dismiss = useCallback(() => setToast(""), []);
  const path = `/projects/${project._id}/retention`;
  const current = String(project.retentionDays || "keep");

  async function save(days) {
    const { retentionDays, deleted } = await apiRequest(path, { uid, method: "PUT", body: { days } });
    if (deleted !== 0) forgetProject(project._id, uid);
    onSaved({ ...project, retentionDays, ...(deleted !== 0 && { feedbackSummary: null }) });
    setChoice(null);
    setToast(deleted === null ? "Saved. Old responses will be gone within an hour." : deleted ? `Saved. ${count(deleted)} deleted.` : "Saved.");
  }
  async function run(action) {
    setPending(true); setError("");
    try { await action(); } catch (error) { setError(error.message); } finally { setPending(false); }
  }
  const choose = (value) => value !== current && run(async () => {
    if (value === "keep") return save(null);
    const old = await apiRequest(`${path}?days=${value}`, { uid });
    if (old.responses) setChoice({ days: Number(value), ...old });
    else await save(Number(value));
  });

  return <div className="space-y-3">
    <Select value={current} onValueChange={choose} disabled={pending}>
      <SelectTrigger aria-label="Delete responses" className="h-10 w-full rounded-lg bg-card sm:w-64" />
      <SelectContent>{["keep", "30", "90", "180", "365", "730"].map((value) => <SelectItem key={value} value={value}>{periods[value]}</SelectItem>)}</SelectContent>
    </Select>
    {!choice && <ErrorMessage>{error}</ErrorMessage>}
    <ConfirmDialog open={!!choice} onClose={() => setChoice(null)} onConfirm={() => run(() => save(choice.days))} pending={pending} error={error}
      title={choice ? `Delete responses ${periods[choice.days].toLowerCase()}?` : ""} description={choice ? warning(choice) : ""} confirmLabel={choice ? `Delete ${count(choice.responses)}` : "Delete"} />
    <ToastNotice message={toast} onClose={dismiss} />
  </div>;
}
