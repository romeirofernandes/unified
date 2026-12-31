import { cycleWorkspaceBackground } from "@/lib/workspace-background";
import { useEffect, type ReactNode } from "react";
import { ThemeProvider, useTheme } from "next-themes";
import { TooltipProvider } from "@/components/ui/tooltip";
import { FluidRoot } from "@/components/fluid-root";
import { AuthProvider } from "@/context/AuthContext";

function AppearanceShortcut() {
  const { resolvedTheme, setTheme } = useTheme();

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target;
      const isTypingTarget =
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

      if (
        !["d", "b"].includes(event.key.toLowerCase()) ||
        event.defaultPrevented ||
        event.isComposing ||
        event.repeat ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        isTypingTarget
      ) {
        return;
      }

      event.preventDefault();
      if (event.key.toLowerCase() === "b") {
        cycleWorkspaceBackground();
      } else {
        // A keyboard toggle is instant; the button cross-fades.
        setTheme(resolvedTheme === "dark" ? "light" : "dark");
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [resolvedTheme, setTheme]);

  return null;
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <FluidRoot>
        <TooltipProvider delayDuration={400}>
          <AppearanceShortcut />
          <AuthProvider>{children}</AuthProvider>
        </TooltipProvider>
      </FluidRoot>
    </ThemeProvider>
  );
}
