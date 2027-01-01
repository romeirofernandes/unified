import { useId } from "react";
import { typeClass } from "@/lib/type-scale";
import { Textarea } from "@/components/ui/textarea";

export const controlClass =
  "h-10 w-full min-w-0 rounded-lg border border-input bg-card px-3 text-base text-foreground outline-none transition-[border-color,box-shadow] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25 disabled:cursor-not-allowed disabled:opacity-50 sm:text-[length:var(--fs-body,13px)]";

export default function FormField({
  label,
  as: control = "input",
  className = "",
  ...props
}) {
  const id = useId();
  const Component = control === "textarea" ? Textarea : control;
  return (
    <div className="min-w-0 space-y-1.5">
      <label
        htmlFor={id}
        className={`${typeClass("body")} block`}
      >
        {label}
      </label>
      <Component
        id={id}
        className={`${Component === "input" ? controlClass : ""} ${className}`}
        {...props}
      />
    </div>
  );
}
