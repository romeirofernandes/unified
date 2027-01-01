import { useEffect, useRef } from "react";
import { Checkbox } from "@/components/motion/checkbox";
import { Button } from "@/components/ui/button";
import { ErrorMessage } from "@/components/shared/PageState";
import { inboxResponse } from "@/lib/inbox";

const dateFormat = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });

const selectedRow = "bg-active shadow-[inset_2px_0_0_var(--ring)]";
const selectedRowWide = "lg:bg-active lg:shadow-[inset_2px_0_0_var(--ring)]";

export default function InboxList({ items, fields, selectedId, explicit, canEdit, checked, onSelect, onCheck, onCheckAll, more }) {
  const list = useRef(null);
  useEffect(() => {
    const row = list.current?.querySelector('[aria-current="true"]');
    row?.scrollIntoView({ block: "nearest" });
    // Arrow keys carry focus along only when it is already in the list.
    if (row && document.activeElement?.matches?.("[data-inbox-row]")) row.focus({ preventScroll: true });
  }, [selectedId]);
  const count = checked.size;
  return <>
    {canEdit && <div className="flex min-h-12 shrink-0 items-center border-b border-border ps-1 pe-4">
      <Checkbox className="size-10 shrink-0 justify-center" aria-label={count === items.length ? "Clear selection" : "Select all loaded responses"} checked={count === items.length} indeterminate={count > 0 && count < items.length} onCheckedChange={() => onCheckAll(count !== items.length)} />
      <p className="text-xs tabular-nums text-muted-foreground" aria-live="polite">{count ? `${count} selected` : "Select all"}</p>
    </div>}
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <ul ref={list} aria-label="Responses" className="divide-y divide-border">
        {items.map((item) => {
          const { primary, timestamp } = inboxResponse(item, fields);
          const selected = item._id === selectedId;
          const text = primary?.value || "No written answer";
          return <li key={item._id} className={`flex items-start ps-1 ${selected ? explicit ? selectedRow : selectedRowWide : "hover:bg-hover"}`}>
            {canEdit && <Checkbox className="mt-1 size-10 shrink-0 justify-center" aria-label={`Select response: ${text.slice(0, 80)}`} checked={checked.has(item._id)} onCheckedChange={(value) => onCheck(item._id, value)} />}
            <button type="button" data-inbox-row aria-current={selected ? "true" : undefined} onClick={() => onSelect(item._id)} className="min-w-0 flex-1 rounded-md py-3.5 pe-4 text-start first:ps-4 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
              <span className="line-clamp-2 break-words text-[13px] leading-5">{text}</span>
              <span className="mt-1 flex min-w-0 gap-2 text-xs leading-4 text-muted-foreground">
                {timestamp > 0 && <time dateTime={new Date(timestamp).toISOString()} className="shrink-0 tabular-nums">{dateFormat.format(timestamp)}</time>}
                {item.outcome?.owner && <span className="truncate">{item.outcome.owner}</span>}
              </span>
            </button>
          </li>;
        })}
      </ul>
      {(more.available || more.error) && <div className="space-y-3 border-t border-border p-4"><ErrorMessage>{more.error}</ErrorMessage><Button variant="secondary" className="w-full" loading={more.loading} onClick={more.load}>Load more</Button></div>}
    </div>
  </>;
}
