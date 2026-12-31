import { Link } from "react-router-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { outcomeStates } from "@/lib/inbox";

export default function InboxEmpty({ filter, counts, onFilter }) {
  const answered = outcomeStates.find((state) => counts[state] > 0);
  const zero = filter === "open" && answered;
  const unused = !answered && !counts.open;
  return <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto rounded-xl border border-border bg-card px-5 py-12 text-center">
    <div className={`flex flex-col items-center gap-5 ${zero ? "motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300" : ""}`}>
      {zero && <HugeiconsIcon icon={CheckmarkCircle02Icon} size={28} strokeWidth={1.5} className="text-[#5f7259] dark:text-[#9db394]" aria-hidden="true" />}
      <h2 className="text-balance text-2xl leading-tight">{unused ? "Responses will land here." : zero ? "Every response has an answer." : `Nothing ${filter} yet.`}</h2>
      {unused ? <Button asChild variant="secondary"><Link to="/dashboard/docs">Set up your form</Link></Button>
        : zero ? <Button variant="secondary" onClick={() => onFilter(answered)}>See what’s {answered}</Button>
          : <Button variant="secondary" onClick={() => onFilter("open")}>Go to open</Button>}
    </div>
  </div>;
}
