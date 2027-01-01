import { HugeiconsIcon } from "@hugeicons/react";

/** Menu items take a component for their icon, so wrap an icon once, outside render. */
export const menuIcon = (source) => function MenuIcon({ size = 16, className }) {
  return <HugeiconsIcon icon={source} size={size} strokeWidth={1.6} className={className} aria-hidden="true" />;
};
