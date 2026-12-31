import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, Delete01Icon } from "@hugeicons/core-free-icons";
import { Checkbox } from "@/components/motion/checkbox";
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
  CollapsibleIndicator,
} from "@/components/motion/collapsible";
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import IconButton from "@/components/shared/IconButton";
import FormField, { controlClass } from "@/components/shared/FormField";
import { fieldTypes } from "@/lib/project-fields";

export default function FieldEditor({
  field,
  index,
  open,
  onOpenChange,
  onChange,
  onRemove,
}) {
  return (
    <Collapsible
      open={open}
      onOpenChange={onOpenChange}
    >
      <div className="flex items-center gap-2 pe-3">
        <CollapsibleTrigger className="min-w-0 flex-1 rounded-xl py-3 pe-2 ps-4 hover:bg-transparent">
          <span className="w-4 shrink-0 text-xs font-normal tabular-nums text-muted-foreground">
            {index + 1}
          </span>
          <span className="min-w-0 flex-1 text-left">
            <span className="block truncate text-sm font-medium">
              {field.label || "New question"}
            </span>
            <span className="block text-xs font-normal text-muted-foreground">
              {fieldTypes.find((type) => type.value === field.type)?.label}
              {field.required ? " · Required" : " · Optional"}
            </span>
          </span>
          <CollapsibleIndicator />
        </CollapsibleTrigger>
        <IconButton
          icon={Delete01Icon}
          variant="destructive-ghost"
          label={`Delete question ${index + 1}`}
          tooltip="Delete question"
          onClick={onRemove}
        />
      </div>
      <CollapsibleContent contentClassName="space-y-4 px-4 pb-5 pt-1">
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_160px]">
          <div className="space-y-1.5 sm:order-last">
            <p
              className="text-[13px] leading-5"
              id={`type-${field.id}`}
            >
              Answer type
            </p>
            <Select
              value={field.type}
              onValueChange={(type) => onChange({ type })}
            >
              <SelectTrigger
                aria-labelledby={`type-${field.id}`}
                className="h-10 w-full rounded-lg bg-card"
              />
              <SelectContent>
                {fieldTypes.map(({ value, label }) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <FormField
            label="Question"
            value={field.label}
            required
            maxLength={240}
            onChange={(event) => onChange({ label: event.target.value })}
            placeholder="What could we improve?"
            autoFocus={open && !field.label}
          />
        </div>
        <Checkbox
          label="Required answer"
          checked={field.required}
          onCheckedChange={(required) => onChange({ required })}
        />
        {field.type === "mcq" && (
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[13px]">Answer options</p>
              <Button
                variant="ghost"
                size="compact"
                onClick={() =>
                  onChange({
                    options: [
                      ...field.options,
                      { id: crypto.randomUUID(), label: "", value: "" },
                    ],
                  })
                }
                disabled={field.options.length >= 20}
              >
                <span className="inline-flex items-center gap-1.5">
                  <HugeiconsIcon icon={Add01Icon} size={16} aria-hidden="true" />
                  Add option
                </span>
              </Button>
            </div>
            {field.options.map((option, optionIndex) => (
              <div key={option.id} className="flex items-center gap-2">
                <span className="w-4 shrink-0 text-xs tabular-nums text-muted-foreground">
                  {optionIndex + 1}
                </span>
                <input
                  aria-label={`Option ${optionIndex + 1}`}
                  className={`${controlClass} flex-1`}
                  required
                  maxLength={160}
                  value={option.label}
                  placeholder="Answer option"
                  onChange={(event) =>
                    onChange({
                      options: field.options.map((item) =>
                        item.id === option.id
                          ? {
                              ...item,
                              label: event.target.value,
                              value: event.target.value,
                            }
                          : item,
                      ),
                    })
                  }
                />
                <IconButton
                  icon={Delete01Icon}
                  variant="destructive-ghost"
                  label={`Delete option ${optionIndex + 1}`}
                  tooltip="Delete option"
                  onClick={() =>
                    onChange({
                      options: field.options.filter(
                        (item) => item.id !== option.id,
                      ),
                    })
                  }
                />
              </div>
            ))}
          </div>
        )}
        {field.type === "slider" && (
          <div className="grid gap-3 sm:grid-cols-3">
            {["min", "max", "step"].map((key) => (
              <FormField
                key={key}
                label={{ min: "Minimum", max: "Maximum", step: "Step" }[key]}
                type="number"
                step="any"
                value={Number.isNaN(field.config[key]) ? "" : field.config[key]}
                required
                onChange={(event) =>
                  onChange({
                    config: {
                      ...field.config,
                      [key]:
                        event.target.value === ""
                          ? NaN
                          : Number(event.target.value),
                    },
                  })
                }
              />
            ))}
          </div>
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}
