import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { cn } from "@/lib/utils";

// A radio group whose options are pictures of themselves.
export default function OptionTiles({ options, value, onChange, labelledBy, renderPreview, className, disabled }) {
  return (
    <RadioGroup value={value} onValueChange={onChange} disabled={disabled} aria-labelledby={labelledBy} className={cn("grid gap-3", className)}>
      {options.map((option) => (
        <Radio.Root
          key={option.value}
          value={option.value}
          render={<div />}
          className="flex min-w-0 cursor-pointer flex-col rounded-xl border border-border p-1.5 outline-none transition-colors hover:border-foreground/25 focus-visible:ring-2 focus-visible:ring-ring data-[checked]:border-fluid-accent data-[checked]:inset-ring data-[checked]:inset-ring-fluid-accent data-[disabled]:pointer-events-none data-[disabled]:opacity-50"
        >
          <span aria-hidden="true" className="flex overflow-hidden rounded-md">{renderPreview(option)}</span>
          <span className="px-1.5 pb-1 pt-2">
            <span className="block text-sm">{option.label}</span>
            {option.description && <span className="block text-pretty text-xs leading-5 text-muted-foreground">{option.description}</span>}
          </span>
        </Radio.Root>
      ))}
    </RadioGroup>
  );
}
