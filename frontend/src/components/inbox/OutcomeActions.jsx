import { HugeiconsIcon } from "@hugeicons/react";
import { Calendar03Icon, CancelCircleIcon, CheckmarkCircle02Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { outcomeLabels, outcomeStates } from "@/lib/inbox";

const icons = { planned: Calendar03Icon, fixed: CheckmarkCircle02Icon, declined: CancelCircleIcon };
const colors = {
  planned: "text-ring",
  fixed: "text-success",
  declined: "text-muted-foreground",
};

export function OutcomeIcon({ state, size = 16 }) {
  return <HugeiconsIcon icon={icons[state]} size={size} strokeWidth={1.6} className={`shrink-0 ${colors[state]}`} aria-hidden="true" />;
}
export function KeyHint({ children, keys }) {
  return <span className="inline-flex items-center gap-2">{children}<kbd className="rounded border border-current/25 px-1 font-sans text-[11px] leading-4">{keys}</kbd></span>;
}

export default function OutcomeActions({ current, sending = false, onChoose }) {
  return <div role="group" aria-label="Outcome" className="flex flex-wrap gap-2 max-sm:w-full max-sm:[&>*]:flex-1 max-sm:[&>*]:px-2">
    {outcomeStates.map((state, index) => {
      const sends = sending && state === "fixed";
      const label = sends ? current === "fixed" ? "Send reply" : "Fix and send reply" : outcomeLabels[state];
      return <Tooltip key={state} content={<KeyHint keys={index + 1}>{sends ? "Emails the reporter" : `Mark ${state}`}</KeyHint>}>
        <Button variant={sends ? "primary" : "secondary"} active={current === state} className={current === state && !sends ? "bg-accent text-accent-foreground shadow-[0_0_0_1px_var(--ring)] hover:bg-accent" : undefined} aria-pressed={current === state} onClick={() => onChoose(state)}>
          <span className="inline-flex items-center gap-2">{sends ? <HugeiconsIcon icon={icons.fixed} size={16} strokeWidth={1.6} aria-hidden="true" /> : <OutcomeIcon state={state} />}{label}</span>
        </Button>
      </Tooltip>;
    })}
  </div>;
}
