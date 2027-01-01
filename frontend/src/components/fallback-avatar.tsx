import { Facehash } from "facehash";
import { cn } from "@/lib/utils";

// Muted enough to sit in a list, dark enough for the white face on top.
const colors = ["#c2410c", "#b45309", "#4d7c0f", "#047857", "#0e7490", "#4f46e5", "#7e22ce", "#be185d", "#a16207", "#1d4ed8", "#9f1239"];

type FallbackAvatarProps = { name: string; size?: number; className?: string };

/** The same name always gets the same face. It is drawn here, so no name or email leaves the page. */
export default function FallbackAvatar({ name, size = 32, className }: FallbackAvatarProps) {
  return (
    <Facehash
      aria-hidden="true"
      name={name}
      size={size}
      colors={colors}
      variant="solid"
      intensity3d="subtle"
      interactive={false}
      showInitial={false}
      className={cn("shrink-0 select-none rounded-full text-white [&_svg]:scale-120", className)}
    />
  );
}
