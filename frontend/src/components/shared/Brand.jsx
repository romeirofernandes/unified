import { Link } from "react-router-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import { UnionCircleIcon } from "@hugeicons/core-free-icons";

export default function Brand({ compact = false }) {
  return (
    <Link
      to="/"
      aria-label="unified home"
      className="inline-flex w-fit items-center gap-2 rounded-lg text-foreground no-underline outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-white inset-shadow-2xs inset-shadow-white/20">
        <HugeiconsIcon icon={UnionCircleIcon} size={18} aria-hidden="true" />
      </span>
      {!compact && <span className="font-serif text-xl leading-none">unified</span>}
    </Link>
  );
}
