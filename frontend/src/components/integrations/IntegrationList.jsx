import { IntegrationLogo } from "./parts";

const dots = { on: "bg-success", error: "bg-destructive", off: "bg-muted-foreground/40" };

/** Everything feedback can reach, each with its live state, so a problem shows without opening anything. */
export default function IntegrationList({ groups, selectedId, explicit, onSelect }) {
  return <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-3">
    {groups.map((group) => <section key={group.id} aria-labelledby={`integrations-${group.id}`}>
      <h2 id={`integrations-${group.id}`} className="px-5 pt-4 pb-1.5 text-xs font-normal text-muted-foreground">{group.label}</h2>
      <ul>{group.items.map(({ id, name, icon, logo, state, status }) => {
        const selected = id === selectedId;
        return <li key={id}><button type="button" aria-current={selected ? "true" : undefined} onClick={() => onSelect(id)} className={`flex w-full items-center gap-3 px-5 py-2.5 text-start outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${selected ? explicit ? "bg-active shadow-[inset_2px_0_0_var(--ring)]" : "hover:bg-hover lg:bg-active lg:shadow-[inset_2px_0_0_var(--ring)]" : "hover:bg-hover"}`}>
          <IntegrationLogo icon={icon} logo={logo} />
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] leading-5">{name}</span>
            <span className="flex min-w-0 items-center gap-1.5 text-xs leading-4 text-muted-foreground"><span aria-hidden="true" className={`size-1.5 shrink-0 rounded-full ${dots[state]}`} /><span className="truncate">{status}</span></span>
          </span>
        </button></li>;
      })}</ul>
    </section>)}
  </div>;
}
