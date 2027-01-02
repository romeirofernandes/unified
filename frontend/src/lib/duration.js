const plural = (count, unit) => `${count} ${unit}${count === 1 ? "" : "s"}`;

export function hoursText(hours) {
  if (hours < 1) return "Under an hour";
  return hours < 48 ? plural(Math.round(hours), "hour") : plural(Math.round(hours / 24), "day");
}

/** How long ago something was, short enough for a list. */
export function ago(date, now = new Date()) {
  const minutes = Math.max(0, (new Date(now) - new Date(date)) / 60000);
  return minutes < 60 ? "Just now" : minutes < 1440 ? plural(Math.floor(minutes / 60), "hour") : plural(Math.floor(minutes / 1440), "day");
}

// Promise dates are whole UTC days, so count days instead of hours.
const dayOf = (date) => Math.floor(new Date(date).getTime() / 86400000);
export const daysUntil = (date, now = new Date()) => dayOf(date) - dayOf(now);

export function dueText(date, now = new Date()) {
  const days = daysUntil(date, now);
  if (days < 0) return `${plural(-days, "day")} overdue`;
  if (days === 0) return "Due today";
  return days === 1 ? "Due tomorrow" : `Due in ${plural(days, "day")}`;
}

// The picker works in local days and the API stores UTC ones. Keep the day the person chose.
export const toDay = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
export function fromDay(value) {
  if (!value) return undefined;
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  return new Date(year, month - 1, day);
}
export const dayFormat = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
