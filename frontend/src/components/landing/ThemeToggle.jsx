import { flushSync } from "react-dom";
import { frames } from "@/lib/theme-switch/effect";
import { switchTheme, upcoming } from "@/lib/theme-switch/switch";
import { useTheme } from "next-themes";
import { HugeiconsIcon } from "@hugeicons/react";
import { ContrastIcon } from "@hugeicons/core-free-icons";
import { Tooltip } from "@/components/ui/tooltip";
import { tactileButtonBase, tactileSecondaryButton } from "./buttonStyles";

export default function ThemeToggle({ compact = false }) {
  const { resolvedTheme, setTheme } = useTheme();
  function toggleTheme(event) {
    const dark = !upcoming(resolvedTheme === "dark");
    switchTheme(event, frames, dark, () => flushSync(() => setTheme(dark ? "dark" : "light")));
  }

  const nextTheme = resolvedTheme === "dark" ? "light" : "dark";

  return (
    <Tooltip content={`Switch to ${nextTheme} theme`}>
      <button
        type="button"
        className={`${tactileButtonBase} ${compact ? "text-muted-foreground hover:bg-foreground/5 hover:text-foreground" : tactileSecondaryButton} size-10 p-0`}
        onClick={toggleTheme}
        aria-label={`Switch to ${nextTheme} theme`}
      >
        <HugeiconsIcon icon={ContrastIcon} size={18} strokeWidth={1.7} aria-hidden="true" />
      </button>
    </Tooltip>
  );
}
