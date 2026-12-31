import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";
import Brand from "@/components/shared/Brand";
import ThemeToggle from "./ThemeToggle";
import { tactileButtonBase, tactilePrimaryButton } from "./buttonStyles";

export default function Navbar() {
  const { user } = useAuth();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 12);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  return (
    <header className={cn("sticky top-0 z-40 w-full border-b px-3 transition-[background-color,border-color] duration-200 ease-out sm:px-6", scrolled ? "border-border bg-background/90 backdrop-blur-md" : "border-transparent bg-background")}>
      <div className="mx-auto flex h-16 w-full max-w-[1152px] items-center justify-between gap-4 px-2 sm:px-8">
        <Brand />
        <nav className="flex items-center gap-1.5 sm:gap-2" aria-label="Main navigation">
          <Link className="rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground no-underline transition-colors duration-150 hover:text-foreground" to="/docs">Docs</Link>
          {!user && <Link className="rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground no-underline transition-colors duration-150 hover:text-foreground max-sm:hidden" to="/login">Sign in</Link>}
          <ThemeToggle compact />
          <Link className={`${tactileButtonBase} ${tactilePrimaryButton} h-9 px-3.5 text-sm pointer-coarse:h-10`} to={user ? "/dashboard" : "/signup"}>
            {user ? "Open workspace" : "Get started"}
          </Link>
        </nav>
      </div>
    </header>
  );
}
