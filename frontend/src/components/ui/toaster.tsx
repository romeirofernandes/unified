import type { CSSProperties } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { AlertCircleIcon, CheckmarkCircle02Icon } from "@hugeicons/core-free-icons";
import { useTheme } from "next-themes";
import { Toaster as Sonner } from "sonner";
import { useIsMobile } from "@/components/ui/sidebar-core";

const style = {
  "--normal-bg": "var(--popover)",
  "--normal-text": "var(--foreground)",
  "--normal-border": "var(--border)",
  "--border-radius": "var(--radius-xl)",
  fontFamily: "inherit",
} as CSSProperties;

export function Toaster() {
  const { resolvedTheme } = useTheme();
  // Phones keep their buttons at the bottom, so toasts go to the top there.
  const phone = useIsMobile(640);
  return <Sonner
    theme={resolvedTheme === "dark" ? "dark" : "light"}
    position={phone ? "top-center" : "bottom-right"}
    duration={6000}
    style={style}
    icons={{
      success: <HugeiconsIcon icon={CheckmarkCircle02Icon} size={18} strokeWidth={1.7} className="text-muted-foreground" />,
      error: <HugeiconsIcon icon={AlertCircleIcon} size={18} strokeWidth={1.7} className="text-destructive" />,
    }}
    toastOptions={{ classNames: {
      toast: "!gap-2.5 !px-4 !py-3.5",
      title: "!font-medium !leading-5 text-pretty",
      actionButton: "!h-7 !rounded-md !bg-muted !px-2.5 !text-[13px] !text-foreground hover:!bg-active",
    } }}
  />;
}
