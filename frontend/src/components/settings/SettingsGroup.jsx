import { useId } from "react";

/** A titled card of rows: what it is on the left, the control on the right. */
export function SettingsGroup({ title, children, className = "" }) {
  const id = useId();
  return <section aria-labelledby={title ? id : undefined} className={`space-y-3 ${className}`}>
    {title && <h2 id={id} className="text-sm font-medium text-muted-foreground">{title}</h2>}
    <div className="divide-y divide-border rounded-xl border border-border bg-card">{children}</div>
  </section>;
}

export function SettingsRow({ label, htmlFor, description, quiet = false, children }) {
  const Label = htmlFor ? "label" : "p";
  return <div className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 ${quiet ? "py-3" : "py-4"}`}>
    <div className="min-w-0 flex-1 basis-56 sm:basis-32">
      <Label htmlFor={htmlFor} className={`block text-sm leading-6 ${quiet ? "" : "font-medium"}`}>{label}</Label>
      {description && <p className="text-pretty text-[13px] leading-5 text-muted-foreground">{description}</p>}
    </div>
    {children}
  </div>;
}
