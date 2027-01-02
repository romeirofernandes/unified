import { issueColor } from "@/lib/issue-color";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { DndContext, DragOverlay, MouseSensor, TouchSensor, useSensor, useSensors, useDraggable, useDroppable, pointerWithin, rectIntersection } from "@dnd-kit/core";
import { motion as Motion, useReducedMotion } from "motion/react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, CheckmarkCircle02Icon, DashedLineCircleIcon, Delete01Icon, Message01Icon, MoreHorizontalIcon, Progress03Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownTrigger, DropdownContent, DropdownSeparator } from "@/components/ui/dropdown";
import { MenuItem } from "@/components/ui/menu-item";
import { menuIcon } from "@/components/shared/menu-icon";
import { raisedCardSurface } from "@/components/ui/cardStyles";
import IconButton from "@/components/shared/IconButton";
import { Select, SelectTrigger, SelectContent, SelectItem } from "@/components/ui/select";

const columns = [
  { id: "todo", label: "To do", icon: DashedLineCircleIcon, color: "text-muted-foreground", empty: "Nothing to do" },
  { id: "in_progress", label: "In progress", icon: Progress03Icon, color: "text-amber-600 dark:text-amber-400", empty: "Nothing in progress" },
  { id: "done", label: "Done", icon: CheckmarkCircle02Icon, color: "text-emerald-600 dark:text-emerald-400", empty: "Nothing done yet" },
];
const icons = Object.fromEntries(columns.map(({ id, icon }) => [id, menuIcon(icon)]));
const DeleteIcon = menuIcon(Delete01Icon);
// Actions stay out of sight until the card or column is in use. Touch screens always show them.
const quiet = "opacity-0 transition-opacity group-hover/card:opacity-100 group-focus-within/card:opacity-100 data-popup-open:opacity-100 pointer-coarse:opacity-100";
const quietColumn = "opacity-0 transition-opacity group-hover/stage:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100";
export function StatusSelect({ value, onChange, disabled, label, id }) {
  return <Select value={value} onValueChange={onChange} disabled={disabled}>
    <SelectTrigger id={id} aria-label={label} className="w-full rounded-md bg-card hover:bg-muted/50 dark:bg-card dark:hover:bg-muted" />
    <SelectContent>{columns.map((column) => <SelectItem key={column.id} value={column.id}>{column.label}</SelectItem>)}</SelectContent>
  </Select>;
}
function CardMenu({ issue, pending, onDelete, onMove }) {
  const others = columns.filter(column => column.id !== issue.status);
  return <DropdownMenu>
    <DropdownTrigger render={<Button variant="ghost" size="icon-compact" disabled={pending} className={`absolute end-2 top-2 ${quiet}`} aria-label={`Actions for ${issue.title}`}><HugeiconsIcon icon={MoreHorizontalIcon} size={18} aria-hidden="true" /></Button>} />
    <DropdownContent align="end" className="min-w-44">
      {others.map((column, index) => <MenuItem key={column.id} index={index} icon={icons[column.id]} label={`Move to ${column.label}`} onSelect={() => onMove(column.id)} />)}
      <DropdownSeparator />
      <MenuItem index={others.length} icon={DeleteIcon} label="Delete issue" className="text-destructive" onSelect={onDelete} />
    </DropdownContent>
  </DropdownMenu>;
}
function CardView({ issue, pending, readOnly, onEdit, onDelete, onMove, handle, overlay = false }) {
  const responses = issue.responseIds?.length || 0;
  const done = issue.status === "done";
  return <article className="group/card relative rounded-lg border border-border bg-background transition-colors hover:border-foreground/25">
    <button type="button" {...handle} disabled={pending} onClick={onEdit} className={`block w-full touch-manipulation rounded-lg p-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring ${readOnly ? "cursor-pointer" : "cursor-grab active:cursor-grabbing"}`}>
      <h3 className={`flex items-start gap-2.5 text-sm font-medium leading-5 ${readOnly ? "" : "pe-7"} ${done ? "text-muted-foreground" : ""}`}><span aria-hidden="true" className={`mt-1.5 size-2 shrink-0 rounded-full ${done ? "opacity-50" : ""}`} style={{ background: issueColor(issue._id) }} /><span className="min-w-0 break-words">{issue.title}</span></h3>
      {issue.description && <p className="mt-1.5 line-clamp-2 break-words ps-[18px] text-[13px] leading-5 text-muted-foreground">{issue.description}</p>}
      {(responses > 0 || issue.sourceKey) && <p className="mt-3 flex items-center gap-1.5 ps-[18px] text-xs tabular-nums text-muted-foreground"><HugeiconsIcon icon={Message01Icon} size={14} aria-hidden="true" />{responses ? `${responses} ${responses === 1 ? "response" : "responses"}` : "From feedback"}</p>}
    </button>
    {!readOnly && !overlay && <CardMenu issue={issue} pending={pending} onDelete={onDelete} onMove={onMove} />}
  </article>;
}
function DraggableCard({ issue, pending, readOnly, onEdit, onDelete, onMove, canOpen, reduced }) {
  const { attributes, listeners, setNodeRef } = useDraggable({ id: issue._id, disabled: pending || readOnly });
  return <Motion.div ref={setNodeRef} layout="position" data-issue-id={issue._id} transition={{ layout: reduced ? { duration: 0 } : { type: "spring", duration: 0.3, bounce: 0 } }}>
    <CardView issue={issue} pending={pending} readOnly={readOnly} onEdit={() => { if (canOpen()) onEdit(issue); }} onDelete={() => onDelete(issue)} onMove={(status) => onMove(issue, status)} handle={{ ...attributes, ...listeners, "aria-label": `Open ${issue.title}` }} />
  </Motion.div>;
}
function Stage({ column, children, count, pending, readOnly, onCreate, onDelete }) {
  const { setNodeRef } = useDroppable({ id: column.id });
  return <section ref={setNodeRef} data-stage={column.id} aria-label={column.label} className="group/stage h-full min-h-0 w-[82vw] shrink-0 sm:w-80 lg:w-auto lg:min-w-0 lg:flex-1">
    {/* The card fits its issues, while the whole column still accepts a drop. */}
    <div className={`flex max-h-full flex-col ${raisedCardSurface}`}>
    <header className="flex h-12 shrink-0 items-center gap-2 pe-2 ps-4">
      <HugeiconsIcon icon={column.icon} size={16} strokeWidth={2} aria-hidden="true" className={column.color} />
      <h2 className="text-sm font-medium">{column.label}</h2><span className="text-sm tabular-nums text-muted-foreground">{count}</span>
      {!readOnly && <div className="ms-auto flex items-center">
        {count > 0 && <IconButton className={quietColumn} variant="destructive-ghost" icon={Delete01Icon} label={`Delete all tickets in ${column.label}`} tooltip="Delete all" disabled={pending} onClick={onDelete} />}
        <IconButton icon={Add01Icon} label={`New issue in ${column.label}`} tooltip="New issue" disabled={pending} onClick={onCreate} />
      </div>}
    </header>
    <Motion.div layoutScroll className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain px-2 pb-2">{children}</Motion.div>
    </div>
  </section>;
}
export default function WorkbenchBoard({ issues, pending, readOnly = false, onCreate, onEdit, onDelete, onDeleteColumn, onMove, emptyTodo }) {
  const [activeId, setActiveId] = useState(null);
  const [placement, setPlacement] = useState(null);
  const target = useRef(null);
  const endedAt = useRef(0);
  const reduced = useReducedMotion();
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }));
  const ordered = issues.map((issue, index) => ({ ...issue, status: issue.status === "backlog" ? "todo" : issue.status, position: issue.position ?? new Date(issue.createdAt || 0).getTime() + index })).sort((a, b) => a.position - b.position);
  const active = ordered.find(issue => issue._id === activeId);
  function finish() { endedAt.current = Date.now(); setActiveId(null); setPlacement(null); target.current = null; }
  function locate(event) {
    const origin = event.activatorEvent.touches?.[0] || event.activatorEvent;
    const x = origin.clientX + event.delta.x, y = origin.clientY + event.delta.y;
    const stage = document.elementFromPoint(x, y)?.closest("[data-stage]");
    if (!stage) { target.current = null; setPlacement(null); return; }
    const cards = [...stage.querySelectorAll("[data-issue-id]")];
    const before = cards.find(card => { const rect = card.getBoundingClientRect(); return y < rect.top + rect.height / 2; });
    const next = { status: stage.dataset.stage, beforeId: before?.dataset.issueId || null };
    if (target.current?.status !== next.status || target.current?.beforeId !== next.beforeId) { target.current = next; setPlacement(next); }
  }
  return <DndContext sensors={sensors} collisionDetection={(args) => { const hits = pointerWithin(args); return hits.length ? hits : rectIntersection(args); }} onDragStart={({ active }) => { setActiveId(active.id); target.current = null; }} onDragMove={locate} onDragCancel={finish} onDragEnd={() => {
    const destination = target.current;
    if (active && destination) {
      const cards = ordered.filter(issue => issue.status === destination.status && issue._id !== active._id);
      const index = destination.beforeId ? cards.findIndex(issue => issue._id === destination.beforeId) : cards.length;
      const previous = cards[index - 1]?.position, next = cards[index]?.position;
      const position = previous !== undefined && next !== undefined ? (previous + next) / 2 : next !== undefined ? next - 1024 : (previous ?? Date.now()) + 1024;
      onMove(active, destination.status, position);
    }
    finish();
  }} accessibility={{ screenReaderInstructions: { draggable: "Drag an issue to move it. Use its actions menu to move it with a keyboard." } }}>
    <div className="flex min-h-0 flex-1 gap-4 overflow-x-auto overflow-y-hidden pb-1" aria-label="Issue board">
      {columns.map(column => {
        const all = ordered.filter(issue => issue.status === column.id);
        const cards = all.filter(issue => issue._id !== activeId);
        const slot = active && (placement ? placement.status === column.id : active.status === column.id);
        const beforeId = placement ? placement.beforeId : all[all.findIndex(issue => issue._id === activeId) + 1]?._id;
        let slotIndex = beforeId ? cards.findIndex(issue => issue._id === beforeId) : cards.length;
        if (slotIndex < 0) slotIndex = cards.length;
        const nodes = cards.map(issue => <DraggableCard key={issue._id} issue={issue} pending={pending} readOnly={readOnly} onEdit={onEdit} onDelete={onDelete} onMove={onMove} canOpen={() => Date.now() - endedAt.current > 250} reduced={reduced} />);
        if (slot) nodes.splice(slotIndex, 0, <Motion.div key="insertion-slot" layout="position" aria-hidden="true" transition={{ layout: reduced ? { duration: 0 } : { type: "spring", duration: 0.3, bounce: 0 } }} className="rounded-lg border border-dashed border-foreground/20"><div className="invisible"><CardView issue={active} overlay /></div></Motion.div>);
        return <Stage key={column.id} column={column} count={all.length} pending={pending} readOnly={readOnly} onCreate={() => onCreate(column.id)} onDelete={() => onDeleteColumn(column)}>{nodes}{!nodes.length && <div className="px-2 pb-3 pt-1 text-[13px] text-muted-foreground"><p>{column.empty}</p>{column.id === "todo" && emptyTodo}</div>}</Stage>;
      })}
    </div>
    {typeof document !== "undefined" && createPortal(<DragOverlay dropAnimation={null} zIndex={80} className="pointer-events-none">{active && <Motion.div initial={{ rotate: 0, boxShadow: "0 2px 4px rgb(0 0 0 / 0.04)" }} animate={{ rotate: reduced ? 0 : -4, boxShadow: "0 0 0 1px rgb(210 68 12 / 0.4), 0 0 0 4px rgb(210 68 12 / 0.16), 0 6px 16px rgb(0 0 0 / 0.12)" }} transition={{ duration: reduced ? 0 : 0.2, ease: [0.215, 0.61, 0.355, 1] }} className="rounded-lg"><CardView issue={active} overlay /></Motion.div>}</DragOverlay>, document.body)}
  </DndContext>;
}
