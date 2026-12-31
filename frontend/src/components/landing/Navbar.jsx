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
    <header className={cn("sticky top-0 z-40 w-full border-b px-5 transition-[background-color,border-color] duration-200 ease-out sm:px-8", scrolled ? "border-[#24231f]/10 bg-[#f4f3ee]/90 backdrop-blur-md dark:border-white/10 dark:bg-[#141413]/90" : "border-transparent")}>
      <div className="mx-auto flex h-16 w-full max-w-[1120px] items-center justify-between gap-4">
        <Brand />
        <nav className="flex items-center gap-1.5 sm:gap-2" aria-label="Main navigation">
          <Link className="rounded-lg px-3 py-2.5 text-sm text-[#56534d] no-underline transition-colors duration-150 hover:text-[#24231f] dark:text-[#c4c0b7] dark:hover:text-white" to="/docs">Docs</Link>
          <ThemeToggle compact />
          <Link className={`${tactileButtonBase} ${tactilePrimaryButton} h-10 px-3.5 text-sm`} to={user ? "/dashboard" : "/signup"}>
            {user ? "Open workspace" : "Get started"}
          </Link>
        </nav>
      </div>
    </header>
  );
}
