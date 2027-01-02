import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";

export default function NewFixButton({ className = "", ...props }) {
  return <Button variant="secondary" size="compact" className={`shrink-0 ${className}`} {...props}><span className="inline-flex items-center gap-1.5"><HugeiconsIcon icon={Add01Icon} size={14} strokeWidth={1.8} aria-hidden="true" />New fix</span></Button>;
}
