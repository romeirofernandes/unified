import { Card } from "@/components/ui/card";
import { raisedCardSurface } from "@/components/ui/cardStyles";

export default function SettingsSection({
  id,
  title,
  description,
  children,
  destructive = false,
  className = "",
}) {
  return (
    <section
      aria-labelledby={`${id}-title`}
      className={`grid items-start gap-3 lg:grid-cols-[minmax(180px,320px)_minmax(0,1fr)] lg:gap-8 ${className}`}
    >
      <div className="space-y-1">
        <h2 id={`${id}-title`} className="text-base font-semibold">
          {title}
        </h2>
        <p className="max-w-sm text-sm leading-5 text-muted-foreground">
          {description}
        </p>
      </div>
      <Card
        className={`${raisedCardSurface} min-w-0 p-5 ${destructive ? "border-destructive/25" : ""}`}
      >
        {children}
      </Card>
    </section>
  );
}
