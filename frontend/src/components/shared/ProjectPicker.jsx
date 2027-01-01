import { useId } from "react";
import { cn } from "@/lib/utils";
import { Select, SelectTrigger, SelectContent, SelectItem } from "@/components/ui/select";

export default function ProjectPicker({ projects, value, onChange, className, triggerClassName = "" }) {
  const id = useId();
  return <div data-project-picker="" className={cn("w-full min-w-0 sm:w-56", className)}>
    <span id={id} className="sr-only">Project</span>
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-labelledby={id} className={cn("h-10 w-full rounded-lg bg-card", triggerClassName)} />
      <SelectContent>{projects.map((project) => <SelectItem key={project._id} value={project._id}>{project.name}</SelectItem>)}</SelectContent>
    </Select>
  </div>;
}

// Holds the picker's place while projects load.
export function PickerSpace() {
  return <div data-project-picker="" aria-hidden="true" className="h-10 w-full sm:w-56" />;
}
