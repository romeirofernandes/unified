import { useEffect, useRef, useState } from "react";
import { Popover } from "@base-ui/react/popover";
import { HugeiconsIcon } from "@hugeicons/react";
import { Calendar03Icon, Cancel01Icon } from "@hugeicons/core-free-icons";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";

interface DatePickerProps {
  value?: Date;
  onValueChange: (date: Date | undefined) => void;
  label: string;
  placeholder?: string;
  min?: Date;
  max?: Date;
  disabled?: boolean;
  className?: string;
}

const format = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" });

export function DatePicker({ value, onValueChange, label, placeholder = "Choose a date", min, max, disabled, className }: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const closing = useRef<ReturnType<typeof setTimeout>>(undefined);
  const text = value ? format.format(value) : placeholder;
  const change = (next: boolean) => { clearTimeout(closing.current); setOpen(next); };
  useEffect(() => () => clearTimeout(closing.current), []);

  return <div className={cn("relative", className)}>
    <Popover.Root open={open} onOpenChange={change}>
      <Popover.Trigger ref={trigger} disabled={disabled} aria-label={`${label}: ${text}`}
        className={cn("flex h-10 w-full items-center gap-2 rounded-lg border border-border bg-card ps-3 text-left text-[13px] outline-none transition-colors hover:bg-hover focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50", value ? "pe-10" : "pe-3 text-muted-foreground")}>
        <HugeiconsIcon icon={Calendar03Icon} size={16} strokeWidth={1.6} className="shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="truncate tabular-nums">{text}</span>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner sideOffset={8} align="end" collisionPadding={12} collisionAvoidance={{ side: "shift", align: "shift" }} className="z-50">
          <Popover.Popup initialFocus={grid} aria-label={label} className="origin-[var(--transform-origin)] rounded-[26px] outline-none transition duration-200 data-[ending-style]:scale-[0.98] data-[ending-style]:opacity-0 data-[starting-style]:scale-[0.97] data-[starting-style]:opacity-0 motion-reduce:transition-none">
            {/* Stay open just long enough to see the day land. */}
            <Calendar value={value} min={min} max={max} gridRef={grid} onSelect={(date) => { onValueChange(date); clearTimeout(closing.current); closing.current = setTimeout(() => setOpen(false), 300); }} />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
    {value && !disabled && <button type="button" aria-label={`Clear ${label.toLowerCase()}`} onClick={() => { change(false); onValueChange(undefined); trigger.current?.focus(); }}
      className="absolute inset-y-1 end-1 grid w-8 place-items-center rounded-md text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring">
      <HugeiconsIcon icon={Cancel01Icon} size={14} strokeWidth={1.8} aria-hidden="true" />
    </button>}
  </div>;
}
