import { HugeiconsIcon } from "@hugeicons/react";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";

/** An icon-only button. `label` is its accessible name; `tooltip` is the short version people see. */
export default function IconButton({ icon, label, tooltip = label, variant = "ghost", size = "icon-compact", ...props }) {
  return (
    <Tooltip content={tooltip}>
      <Button variant={variant} size={size} aria-label={label} {...props}>
        <HugeiconsIcon icon={icon} size={16} aria-hidden="true" />
      </Button>
    </Tooltip>
  );
}
