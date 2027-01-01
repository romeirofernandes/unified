import { Link } from "react-router-dom";
import BrandMark from "./BrandMark";

export default function Brand({ compact = false }) {
  return (
    <Link
      to="/"
      aria-label="unified home"
      className="inline-flex w-fit items-center gap-2 rounded-lg text-foreground no-underline outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    >
      <BrandMark className="size-7 shrink-0" />
      {!compact && <span className="font-heading text-[17px] font-semibold leading-none tracking-[-0.03em]">unified</span>}
    </Link>
  );
}
