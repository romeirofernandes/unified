import { useId, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Select, SelectTrigger, SelectContent, SelectItem } from "@/components/ui/select";
import { ErrorMessage } from "@/components/shared/PageState";

/** Every integration looks the same: what it is, whether it works, and its settings once it does. Narrow cards put the text on its own line. */
export function IntegrationCard({ icon, logo, title, description, connected = false, action, error, children }) {
  const id = useId();
  return <section aria-labelledby={id} className="@container/card min-w-0 rounded-xl border border-border bg-card">
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3 p-5">
      <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-lg border border-border bg-background">{typeof logo === "string" ? <img src={logo} alt="" className="size-5" /> : logo || <HugeiconsIcon icon={icon} size={20} strokeWidth={1.6} />}</span>
      <div className="order-last min-w-0 basis-full @lg/card:order-none @lg/card:flex-1 @lg/card:basis-56">
        <h3 id={id} className="flex items-center gap-2 text-[15px] leading-6 font-semibold">{title}{connected && <span className="size-1.5 rounded-full bg-success"><span className="sr-only">Connected</span></span>}</h3>
        <p className="text-pretty text-[13px] leading-5 text-muted-foreground">{description}</p>
      </div>
      {action && <div className="ms-auto flex min-h-10 shrink-0 flex-wrap items-center gap-2">{action}</div>}
    </div>
    {error && <div className="px-5 pb-5"><ErrorMessage>{error}</ErrorMessage></div>}
    {children && <div className="space-y-5 border-t border-border p-5 empty:hidden">{children}</div>}
  </section>;
}

export function LabelledSelect({ label, value, onChange, options, disabled = false, className = "" }) {
  const id = useId();
  return <div className={`flex min-w-0 flex-col gap-1.5 ${className}`}>
    <p id={id} className="text-[13px] leading-5">{label}</p>
    <Select value={value} onValueChange={onChange} disabled={disabled}>
      <SelectTrigger aria-labelledby={id} className="h-10 w-full rounded-lg bg-background" />
      <SelectContent>{options.map((option) => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
    </Select>
  </div>;
}

/** One request at a time, with its name so only the button that started it spins. */
export function useAction() {
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const busy = useRef(false);
  async function run(name, action) {
    if (busy.current) return false;
    busy.current = true; setPending(name); setError("");
    try { await action(); return true; }
    catch (error) { setError(error.message); return false; }
    finally { busy.current = false; setPending(""); }
  }
  return { pending, error, setError, run };
}

export const when = (value) => value ? new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "Not yet";
