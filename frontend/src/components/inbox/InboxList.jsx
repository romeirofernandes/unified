import { useEffect, useId, useRef } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Alert02Icon, CheckmarkBadge01Icon, CursorPointer01Icon, Image01Icon, SparklesIcon } from "@hugeicons/core-free-icons";
import { Checkbox } from "@/components/motion/checkbox";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { ErrorMessage } from "@/components/shared/PageState";
import { ago, dayFormat, daysUntil, dueText } from "@/lib/duration";
import { groupByAge, inboxResponse } from "@/lib/inbox";

const selectedRow = "bg-active shadow-[inset_2px_0_0_var(--ring)]";
const selectedRowWide = "hover:bg-hover lg:bg-active lg:shadow-[inset_2px_0_0_var(--ring)]";

/** What came with the words, so a row with a picture or a suggested answer stands out. */
function Marks({ item }) {
  const marks = [
    item.verdict?.answer === "no" && [Alert02Icon, "Still broken for them", "text-destructive"],
    item.verdict?.answer === "yes" && [CheckmarkBadge01Icon, "They confirmed the fix", "text-success"],
    item.proposal && [SparklesIcon, "Has a suggested answer", "text-fluid-accent"],
    item.pins?.length > 0 && [CursorPointer01Icon, "They pointed at something on the page"],
    item.hasScreenshot && [Image01Icon, "Has a screenshot"],
  ].filter(Boolean);
  return marks.length > 0 && <span className="ms-auto flex shrink-0 gap-1.5">{marks.map(([icon, label, color = ""]) => <Tooltip key={label} content={label}><span className={color}><HugeiconsIcon icon={icon} size={14} strokeWidth={1.7} aria-hidden="true" /><span className="sr-only">{label}</span></span></Tooltip>)}</span>;
}

function Row({ item, fields, filter, selected, explicit, canEdit, checked, selecting, onSelect, onCheck }) {
  const { primary, timestamp } = inboxResponse(item, fields);
  const text = primary?.value || "No written answer";
  const at = filter === "open" ? timestamp : item.outcome?.decidedAt;
  const late = filter === "planned" && item.dueAt && daysUntil(item.dueAt) < 0;
  return <li className={`group/row relative transition-colors ${selected ? explicit ? selectedRow : selectedRowWide : "hover:bg-hover"}`}>
    <button type="button" data-inbox-row aria-current={selected ? "true" : undefined} onClick={() => onSelect(item._id)} className={`block w-full py-3 ps-5 text-start outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring ${canEdit ? "pe-11" : "pe-5"}`}>
      <span className="line-clamp-2 break-words text-[13px] leading-5">{text}</span>
      <span className="mt-1 flex min-w-0 items-center gap-2 text-xs leading-4 text-muted-foreground">
        {filter === "planned" && item.dueAt ? <time dateTime={item.dueAt} title={dayFormat.format(new Date(item.dueAt))} className={`shrink-0 tabular-nums ${late ? "text-destructive" : ""}`}>{dueText(item.dueAt)}</time>
          : at && <time dateTime={new Date(at).toISOString()} className="shrink-0 tabular-nums">{ago(at)}{ago(at) !== "Just now" && " ago"}</time>}
        {item.outcome?.owner && <span className="truncate">{item.outcome.owner}</span>}
        <Marks item={item} />
      </span>
    </button>
    {canEdit && <Checkbox className={`absolute end-1 top-0.5 size-10 justify-center transition-opacity ${checked || selecting ? "" : "opacity-0 group-hover/row:opacity-100 focus-within:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100"}`} aria-label={`Select response: ${text.slice(0, 80)}`} checked={checked} onCheckedChange={(value) => onCheck(item._id, value)} />}
  </li>;
}

export default function InboxList({ items, fields, filter, selectedId, explicit, canEdit, checked, onSelect, onCheck, more }) {
  const list = useRef(null);
  const id = useId();
  useEffect(() => {
    const row = list.current?.querySelector('[aria-current="true"]');
    row?.scrollIntoView({ block: "nearest" });
    // Arrow keys carry focus along only when it is already in the list.
    if (row && document.activeElement?.matches?.("[data-inbox-row]")) row.focus({ preventScroll: true });
  }, [selectedId]);
  return <div ref={list} className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-3">
    {groupByAge(items, filter).map((group, index) => <section key={group.label + index} aria-labelledby={`${id}-${index}`}>
      <h2 id={`${id}-${index}`} className="px-5 pt-4 pb-1.5 text-xs font-normal text-muted-foreground">{group.label}</h2>
      <ul>{group.items.map((item) => <Row key={item._id} item={item} fields={fields} filter={filter} selected={item._id === selectedId} explicit={explicit} canEdit={canEdit} checked={checked.has(item._id)} selecting={checked.size > 0} onSelect={onSelect} onCheck={onCheck} />)}</ul>
    </section>)}
    {(more.available || more.error) && <div className="space-y-3 p-4"><ErrorMessage>{more.error}</ErrorMessage><Button variant="secondary" className="w-full" loading={more.loading} onClick={more.load}>Load more</Button></div>}
  </div>;
}
