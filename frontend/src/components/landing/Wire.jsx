import { cn } from "@/lib/utils";

const port = "absolute top-1/2 size-[9px] -translate-y-1/2 rounded-full border bg-background transition-colors duration-200";

// A dotted line between two things, with the solid line drawn over it as `children`. `quiet` greys the ends.
export default function Wire({ joined, quiet, className, children }) {
  const start = quiet ? "border-(--rail)" : "border-ring";
  const tone = joined && !quiet ? "border-ring" : "border-(--rail)";
  return (
    <span aria-hidden="true" className={cn("relative block h-[9px]", className)}>
      <span className="rule absolute inset-x-[9px] top-1/2 -translate-y-1/2" />
      {children}
      <span className={cn(port, "left-0", start)} />
      <span className={cn(port, "right-0", tone)} />
    </span>
  );
}
