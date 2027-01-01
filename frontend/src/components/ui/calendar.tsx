// Adapted from Pin UI by Rachit Thakur (MIT): https://github.com/shadcn-labs/pin-ui
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion, type Transition } from "motion/react";
import "./calendar.css";

interface CalendarProps {
  value?: Date;
  onSelect: (date: Date) => void;
  /** First and last day that can be picked. */
  min?: Date;
  max?: Date;
  /** The day grid, so a popup can send focus there. */
  gridRef: RefObject<HTMLDivElement | null>;
}

const morph: Transition = { type: "spring", visualDuration: 0.42, bounce: 0.16 };
const fade = (delay = 0): Transition => ({ duration: 0.22, ease: [0.25, 0.1, 0.25, 1], delay });
const blurred: Transition = { ...morph, opacity: fade(), filter: fade() };

const monthName = (month: number, style: "long" | "short") => new Date(2000, month, 1).toLocaleDateString("en", { month: style });
const months = Array.from({ length: 12 }, (_, month) => ({ long: monthName(month, "long"), short: monthName(month, "short") }));
const weekdays = ["M", "T", "W", "T", "F", "S", "S"];

const dayOf = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const daysIn = (year: number, month: number) => new Date(year, month + 1, 0).getDate();
const same = (a?: Date, b?: Date) => !!a && !!b && a.getTime() === b.getTime();
const monthIndex = (date: Date) => date.getFullYear() * 12 + date.getMonth();
const rows = <T,>(items: T[], size: number) => Array.from({ length: Math.ceil(items.length / size) }, (_, row) => items.slice(row * size, (row + 1) * size));

// Browsing moves `cursor`. Nothing is chosen until a day is clicked or Enter is pressed.
export function Calendar({ value, onSelect, min, max, gridRef }: CalendarProps) {
  const reduced = useReducedMotion();
  const id = useId();
  const first = min && dayOf(min);
  const last = max && dayOf(max);
  const clamp = (date: Date) => (first && date < first ? first : last && date > last ? last : date);
  const today = dayOf(new Date());
  const chosen = value && dayOf(value);

  const [cursor, setCursor] = useState(() => chosen ?? clamp(today));
  const [direction, setDirection] = useState(0);
  const [hover, setHover] = useState<string | null>(null);
  const [tears, setTears] = useState(0);
  const [picking, setPicking] = useState(false);
  const [pickYear, setPickYear] = useState(cursor.getFullYear());
  const [yearDirection, setYearDirection] = useState(1);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const total = daysIn(year, month);
  const lead = (new Date(year, month, 1).getDay() + 6) % 7;
  const cells = useMemo(() => Array.from({ length: lead + total }, (_, index) => (index < lead ? null : new Date(year, month, index - lead + 1))), [lead, total, year, month]);
  const allowed = (date: Date) => !(first && date < first) && !(last && date > last);
  const canTurn = (by: number) => (by < 0 ? !first || monthIndex(cursor) > monthIndex(first) : !last || monthIndex(cursor) < monthIndex(last));
  const canStepYear = (by: number) => (by < 0 ? !first || pickYear > first.getFullYear() : !last || pickYear < last.getFullYear());

  // The months leave with the focus they had, so hand it back to the days.
  const wasPicking = useRef(false);
  useEffect(() => {
    if (wasPicking.current && !picking) gridRef.current?.focus({ preventScroll: true });
    wasPicking.current = picking;
  }, [picking, gridRef]);

  const moveTo = (date: Date) => {
    const next = clamp(date);
    const change = monthIndex(next) - monthIndex(cursor);
    if (change) { setDirection(Math.sign(change)); setHover(null); }
    setCursor(next);
  };
  const toMonth = (toYear: number, toMonth: number) => {
    const start = new Date(toYear, toMonth, 1);
    moveTo(new Date(start.getFullYear(), start.getMonth(), Math.min(cursor.getDate(), daysIn(start.getFullYear(), start.getMonth()))));
  };
  const turn = (by: number) => {
    if (!canTurn(by)) return;
    setTears((count) => count + 1);
    setPicking(false);
    toMonth(year, month + by);
  };
  const stepYear = (by: number) => {
    if (!canStepYear(by)) return;
    setYearDirection(by);
    setPickYear(pickYear + by);
  };
  const choose = (date: Date) => { moveTo(date); onSelect(date); };

  const onGridKey = (event: KeyboardEvent) => {
    const by = (days: number) => () => moveTo(new Date(year, month, cursor.getDate() + days));
    const keys: Record<string, () => void> = {
      ArrowLeft: by(-1), ArrowRight: by(1), ArrowUp: by(-7), ArrowDown: by(7),
      PageUp: () => turn(-1), PageDown: () => turn(1),
      Home: () => moveTo(new Date(year, month, 1)), End: () => moveTo(new Date(year, month, total)),
      Enter: () => choose(cursor), " ": () => choose(cursor),
    };
    if (!keys[event.key]) return;
    event.preventDefault();
    keys[event.key]();
  };
  const onPickerKey = (event: KeyboardEvent) => {
    if (!picking) return;
    if (event.key === "Escape") { event.stopPropagation(); setPicking(false); }
    else if (event.key === "PageUp" || event.key === "PageDown") { event.preventDefault(); stepYear(event.key === "PageUp" ? -1 : 1); }
  };

  const cellId = (date: Date) => `${id}-${date.getDate()}`;
  const monthKey = `${year}-${month}`;
  const rowDelay = (row: number, base: number, step: number) => (reduced ? 0 : base + row * step);

  return <div className="pcal" onKeyDown={onPickerKey}>
    <LayoutGroup id={id}>
      <div className="pcal-card">
        <header className="pcal-head">
          <div className="pcal-title">
            <span className="sr-only" aria-live="polite">{`${months[month].long} ${cursor.getDate()}, ${year}`}</span>
            <span className="pcal-day" aria-hidden="true"><Odometer value={String(cursor.getDate())} /></span>
            <button type="button" className="pcal-month-button" aria-expanded={picking} aria-label={picking ? "Back to days" : `Change month or year, ${months[month].long} ${year}`} onClick={() => { setPickYear(year); setHover(null); setPicking(!picking); }}>
              <span className="pcal-month" aria-hidden="true">
                <AnimatePresence initial={false} mode="popLayout" custom={direction}>
                  <motion.span key={monthKey} className="block" custom={direction} variants={slide(14, 4)} initial="enter" animate="center" exit="exit" transition={blurred}>{months[month].long}</motion.span>
                </AnimatePresence>
              </span>
              <span className="pcal-year" aria-hidden="true"><Odometer value={String(year)} /></span>
              <motion.svg className="pcal-chevron" viewBox="0 0 12 12" fill="none" aria-hidden="true" animate={{ rotate: picking ? 180 : 0 }} transition={morph}>
                <path d="m3 4.5 3 3 3-3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
              </motion.svg>
            </button>
          </div>
          <TearOff tears={tears} day={cursor.getDate()} disabled={!canTurn(1)} onTear={() => turn(1)} />
        </header>

        <div className="pcal-progress" data-picking={picking || undefined}>
          <Step label="Previous month" by={-1} disabled={!canTurn(-1)} onStep={turn} />
          {Array.from({ length: 4 }, (_, index) => <span key={index} className="pcal-segment" aria-hidden="true">
            <motion.span className="pcal-fill" initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: Math.max(0, Math.min(1, (cursor.getDate() / total) * 4 - index)) }} transition={{ ...morph, delay: rowDelay(index, 0.05, 0.04) }} />
          </span>)}
          <Step label="Next month" by={1} disabled={!canTurn(1)} onStep={turn} />
        </div>

        <div className="pcal-body">
          <AnimatePresence initial={false} mode="popLayout">
            {picking ? <motion.div key="picker" {...swap}>
              <div className="pcal-year-row">
                <Step label="Previous year" by={-1} disabled={!canStepYear(-1)} onStep={stepYear} />
                <span className="pcal-year-big" aria-live="polite" aria-label={`Year ${pickYear}`}><Odometer value={String(pickYear)} direction={yearDirection} /></span>
                <Step label="Next year" by={1} disabled={!canStepYear(1)} onStep={stepYear} />
              </div>
              <div className="pcal-months" role="group" aria-label={`Months of ${pickYear}`} onPointerLeave={() => setHover(null)}>
                {months.map((name, index) => {
                  const current = pickYear === year && index === month;
                  const disabled = (!!first && new Date(pickYear, index + 1, 0) < first) || (!!last && new Date(pickYear, index, 1) > last);
                  const key = `month-${index}`;
                  return <motion.button key={index} type="button" className="pcal-month-cell" disabled={disabled} aria-pressed={current} aria-label={`${name.long} ${pickYear}`} data-on={current || undefined}
                    onPointerEnter={(event) => event.pointerType === "mouse" && setHover(key)} onClick={() => { toMonth(pickYear, index); setPicking(false); }} whileTap={reduced ? undefined : { scale: 0.92 }}>
                    {hover === key && !current && !disabled && <motion.span layoutId="month-hover" className="pcal-month-mark" transition={morph} />}
                    {current && <motion.span layoutId="month-current" className="pcal-month-mark" data-on transition={morph} />}
                    <span className="pcal-number">{name.short}</span>
                  </motion.button>;
                })}
              </div>
            </motion.div> : <motion.div key="days" {...swap}>
              <div className="pcal-week" aria-hidden="true">{weekdays.map((name, index) => <span key={index}>{name}</span>)}</div>
              <div ref={gridRef} className="pcal-grid-wrap" role="grid" aria-label={`${months[month].long} ${year}`} aria-activedescendant={cellId(cursor)} tabIndex={0} onKeyDown={onGridKey} onPointerLeave={() => setHover(null)}>
                <AnimatePresence initial={false} mode="popLayout" custom={direction}>
                  <motion.div key={monthKey} role="rowgroup" custom={direction} variants={slide(28, 6)} initial={reduced ? false : "enter"} animate="center" exit="exit" transition={blurred}>
                    {rows(cells, 7).map((week, row) => <div key={row} role="row" className="pcal-row">
                      {week.map((date, column) => {
                        if (!date) return <span key={column} aria-hidden="true" />;
                        const key = `${monthKey}-${date.getDate()}`;
                        const onCursor = same(date, cursor);
                        const isChosen = same(date, chosen);
                        const isToday = same(date, today);
                        const disabled = !allowed(date);
                        return <motion.button key={column} id={cellId(date)} type="button" role="gridcell" tabIndex={-1} disabled={disabled} className="pcal-date"
                          aria-selected={isChosen} aria-current={isToday ? "date" : undefined} aria-label={`${months[month].long} ${date.getDate()}, ${year}`}
                          data-chosen={isChosen || undefined} data-cursor={onCursor || undefined} data-today={isToday || undefined}
                          onPointerEnter={(event) => event.pointerType === "mouse" && setHover(key)} onClick={() => choose(date)} whileTap={reduced ? undefined : { scale: 0.9 }}
                          initial={reduced || direction ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
                          transition={{ ...morph, opacity: fade(direction ? 0 : rowDelay(row, 0.06, 0.03)), y: { ...morph, delay: direction ? 0 : rowDelay(row, 0.06, 0.03) } }}>
                          {hover === key && !onCursor && !isChosen && !disabled && <motion.span layoutId="day-hover" className="pcal-mark" transition={morph} />}
                          {onCursor && <motion.span layoutId="day-cursor" className="pcal-mark" data-on={isChosen || undefined} data-cursor transition={morph} />}
                          <span className="pcal-number">{date.getDate()}</span>
                        </motion.button>;
                      })}
                    </div>)}
                  </motion.div>
                </AnimatePresence>
              </div>
            </motion.div>}
          </AnimatePresence>
        </div>
      </div>
    </LayoutGroup>
  </div>;
}

const swap = {
  initial: { opacity: 0, scale: 0.97, filter: "blur(6px)" },
  animate: { opacity: 1, scale: 1, filter: "blur(0px)" },
  exit: { opacity: 0, scale: 0.97, filter: "blur(6px)" },
  transition: blurred,
};
const slide = (distance: number, blur: number) => ({
  enter: (direction: number) => ({ opacity: 0, x: direction * distance, filter: `blur(${blur}px)` }),
  center: { opacity: 1, x: 0, filter: "blur(0px)" },
  exit: (direction: number) => ({ opacity: 0, x: direction * -distance, filter: `blur(${blur}px)` }),
});

// Stays focusable at its limit, so the keyboard never loses its place.
function Step({ label, by, disabled, onStep }: { label: string; by: number; disabled: boolean; onStep: (by: number) => void }) {
  const reduced = useReducedMotion();
  return <motion.button type="button" className="pcal-step" aria-label={label} aria-disabled={disabled} onClick={() => onStep(by)} whileTap={reduced || disabled ? undefined : { scale: 0.86, x: by * 2 }} transition={morph}>
    <svg viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d={by < 0 ? "M7.5 3 4.5 6l3 3" : "m4.5 3 3 3-3 3"} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
  </motion.button>;
}

// Each character that changes rolls through. The others stay put.
function Odometer({ value, direction = 1 }: { value: string; direction?: number }) {
  const from = direction >= 0 ? 70 : -70;
  return <AnimatePresence initial={false} mode="popLayout">
    {value.split("").map((character, index) => <motion.span key={`${value.length - index}:${character}`} className="inline-block" layout="position"
      initial={{ y: `${from}%`, opacity: 0, filter: "blur(3px)" }} animate={{ y: 0, opacity: 1, filter: "blur(0px)" }} exit={{ y: `${-from}%`, opacity: 0, filter: "blur(3px)" }} transition={blurred}>{character}</motion.span>)}
  </AnimatePresence>;
}

// The little calendar in the corner. Pressing it tears a page off and turns to the next month.
function TearOff({ tears, day, disabled, onTear }: { tears: number; day: number; disabled: boolean; onTear: () => void }) {
  const reduced = useReducedMotion();
  const animated = tears > 0 && !reduced;
  // Next month already has a labelled button, so this one stays out of the tab order.
  return <motion.button type="button" className="pcal-icon" aria-hidden="true" tabIndex={-1} disabled={disabled} onClick={onTear} whileHover={reduced ? undefined : { y: -1.5, rotate: -2 }} whileTap={reduced ? undefined : { scale: 0.92 }} transition={morph}>
    <span className="pcal-icon-top" />
    {animated && <motion.span key={tears} className="pcal-icon-top origin-top" initial={{ rotateX: 0, opacity: 1, y: 0 }} animate={{ rotateX: 75, opacity: 0, y: -10 }} transition={{ duration: 0.45, ease: [0.4, 0, 0.2, 1] }} />}
    <span className="pcal-dots">
      {Array.from({ length: 21 }, (_, index) => <motion.span key={`${index}-${tears}`} className="pcal-dot" data-on={index === (day - 1) % 21 || undefined} initial={animated ? { scale: 0.3, opacity: 0 } : false} animate={{ scale: 1, opacity: 1 }} transition={{ ...morph, delay: animated ? 0.12 + (index % 7) * 0.018 + Math.floor(index / 7) * 0.03 : 0 }} />)}
    </span>
  </motion.button>;
}
