import { useEffect, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { ThemeProvider, useTheme } from "next-themes";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { FluidRoot } from "@/components/fluid-root";
import { AuthProvider } from "@/context/AuthContext";
import { frames } from "@/lib/theme-switch/effect";
import { switchTheme, upcoming } from "@/lib/theme-switch/switch";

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
        event.key.toLowerCase() !== "d" ||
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
      const dark = !upcoming(resolvedTheme === "dark");
      switchTheme(event, frames, dark, () => flushSync(() => setTheme(dark ? "dark" : "light")));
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
          <Toaster />
          <AuthProvider>{children}</AuthProvider>
        </TooltipProvider>
      </FluidRoot>
    </ThemeProvider>
  );
}
