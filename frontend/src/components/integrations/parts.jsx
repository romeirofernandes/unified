import { useId, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Select, SelectTrigger, SelectContent, SelectItem } from "@/components/ui/select";
import { ErrorMessage } from "@/components/shared/PageState";

export function IntegrationLogo({ icon, logo, size = "size-9", mark = "size-[18px]" }) {
  return <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-lg border border-border bg-background ${size}`}>
    {typeof logo === "string" ? <img src={logo} alt="" className={`${mark} object-contain`} /> : logo ? <span className={`${mark} [&>svg]:size-full`}>{logo}</span> : <HugeiconsIcon icon={icon} className={mark} strokeWidth={1.6} />}
  </span>;
}

/** One integration at a time: what it does, the one thing to do next, its settings, and what it sends. */
export function IntegrationDetail({ icon, logo, title, description, action, error, preview, children }) {
  return <div className="@container min-h-0 flex-1 overflow-y-auto overscroll-contain">
    <div className="mx-auto max-w-5xl space-y-8 px-5 py-6 lg:px-8 lg:py-8">
      <div className="flex flex-wrap items-start gap-x-4 gap-y-4">
        <IntegrationLogo icon={icon} logo={logo} size="size-12" mark="size-6" />
        <div className="min-w-0 max-w-xl flex-1 basis-40">
          <h2 className="font-heading text-2xl leading-8 font-semibold tracking-[-0.022em]">{title}</h2>
          <p className="mt-1 break-words text-sm leading-6 text-pretty text-muted-foreground">{description}</p>
        </div>
        {action && <div className="flex min-h-12 shrink-0 flex-wrap @lg:ms-auto items-center gap-2">{action}</div>}
      </div>
      {error && <ErrorMessage>{error}</ErrorMessage>}
      <div className={preview && children ? "grid items-start gap-8 @2xl:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]" : "max-w-xl empty:hidden"}>
        {children && <div className="min-w-0 space-y-6">{children}</div>}
        {preview}
      </div>
    </div>
  </div>;
}

export function LabelledSelect({ label, value, onChange, options, disabled = false, hideLabel = false, className = "" }) {
  const id = useId();
  return <div className={`flex min-w-0 flex-col gap-1.5 ${className}`}>
    <p id={id} className={hideLabel ? "sr-only" : "text-[13px] leading-5"}>{label}</p>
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
