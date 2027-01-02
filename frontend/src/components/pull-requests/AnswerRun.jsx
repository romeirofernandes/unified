import { useState } from "react";
import FormField from "@/components/shared/FormField";
import { Button } from "@/components/ui/button";

/** Lets a person settle what stopped the run, or just have it look again. */
export default function AnswerRun({ question, pending, onRetry }) {
  const [answer, setAnswer] = useState("");
  const text = answer.trim();
  return <form className="mt-5 max-w-xl space-y-3" onSubmit={(event) => { event.preventDefault(); onRetry(text); }}>
    <FormField as="textarea" label={question || "Anything that would help it?"} rows={3} maxLength={1000} required={!!question} value={answer} disabled={pending} onChange={(event) => setAnswer(event.target.value)} placeholder={question ? "Your answer" : "Optional. Name the page, the exact wording, or how it should look."} />
    <Button type="submit" loading={pending} disabled={!!question && !text}>{question ? "Answer and continue" : "Try again"}</Button>
  </form>;
}
