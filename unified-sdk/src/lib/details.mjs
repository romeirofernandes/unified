const REMOVED = "[removed]";
export const maxErrors = 5;

// Order matters: whole addresses and labelled secrets go before the looser patterns.
const rules = [
  [/\b([a-z][a-z\d+.-]*:\/\/)[^\s/@"'<>]+@/gi, "$1"],
  [/([a-z][a-z\d+.-]*:\/\/[^\s?#"'<>]*)[?#][^\s"'<>)]*/gi, "$1"],
  [/[?#&][^\s=?#&"'<>]+=[^\s"'<>)]*/g, ""],
  [/[^\s@"'<>()[\]{}:;,=/\\]+(?:@|%40)[^\s@"'<>()[\]{}:;,=/\\]+\.[^\s@"'<>()[\]{}:;,=/\\]+/gi, "[email]"],
  [/\b(?:bearer|basic)\s+[\w+/=.~-]{6,}/gi, REMOVED],
  [/\beyJ[\w-]+\.[\w-]+(?:\.[\w-]*)?/g, REMOVED],
  [/((?:token|secret|password|passwd|pwd|api[_-]?key|authorization|cookie|session(?:[_-]?id)?|credential)s?["']?\s*[:=]\s*)(?!\[removed\])(?:"[^"]*"|'[^']*'|[^\s"',;}]+)/gi, `$1${REMOVED}`],
  [/\b(?:sk|pk|rk|gh[opsur]|github_pat|glpat|xox[abeoprs]|npm|whsec)[_-][\w-]{8,}/g, REMOVED],
  [/\b(?:AKIA|ASIA|AIza)[\w-]{12,}/g, REMOVED],
  // Long runs that mix letters and digits are ids or keys, not words.
  [/(?<![\w+=~-])(?=[\w+=~-]*\d)(?=[\w+=~-]*[a-z])[\w+=~-]{24,}/gi, REMOVED],
  [/\+?\d(?:[ ()-]{0,2}\d){8,}/g, REMOVED],
];

export function cleanText(value, limit = 300) {
  if (typeof value !== "string" && typeof value !== "number") return "";
  let text = String(value);
  // Drop the last word when cutting, or half an address could slip past the rules.
  if (text.length > 2000) text = text.slice(0, 2000).replace(/\S*$/, "");
  text = text.replace(/\s+/g, " ");
  for (const [pattern, replacement] of rules) text = text.replace(pattern, replacement);
  text = text.trim();
  return text.length > limit ? `${text.slice(0, limit - 3).trimEnd()}...` : text;
}

export function pageAddress(href) {
  try {
    const url = new URL(href);
    // A file address holds folder names from the person's computer.
    if (!["http:", "https:"].includes(url.protocol)) return undefined;
    return url.origin + cleanText(url.pathname, 500 - url.origin.length);
  } catch { return undefined; }
}

const browsers = [
  ["Edge", /\bEdg(?:e|A|iOS)?\/(\d+)/], ["Opera", /\b(?:OPR|OPiOS)\/(\d+)/], ["Samsung Internet", /\bSamsungBrowser\/(\d+)/],
  ["Firefox", /\b(?:Firefox|FxiOS)\/(\d+)/], ["Chrome", /\b(?:Chrome|CriOS)\/(\d+)/], ["Safari", /\bVersion\/(\d+)[\d.]* .*Safari\//],
];
export function browserName(agent = "") {
  for (const [name, pattern] of browsers) {
    const match = agent.match(pattern);
    if (match) return `${name} ${match[1]}`;
  }
  return "Other browser";
}

export function systemName(agent = "", touchPoints = 0) {
  const ios = agent.match(/\b(iPhone|iPad|iPod)\b.*? OS (\d+)(?:_(\d+))?/);
  if (ios) return `${ios[1] === "iPad" ? "iPadOS" : "iOS"} ${ios[2]}${ios[3] ? `.${ios[3]}` : ""}`;
  // iPads ask for desktop pages by default and then call themselves a Mac.
  if (/Macintosh/.test(agent)) return touchPoints > 1 ? "iPadOS" : "macOS";
  const android = agent.match(/Android(?: (\d+))?/);
  if (android) return android[1] ? `Android ${android[1]}` : "Android";
  if (/Windows/.test(agent)) return "Windows";
  if (/CrOS/.test(agent)) return "ChromeOS";
  if (/Linux/.test(agent)) return "Linux";
  return "Other system";
}

export function collectDetails({ appVersion, errors = [] } = {}, view = window) {
  const { userAgent, maxTouchPoints, language } = view.navigator;
  const details = {
    page: pageAddress(view.location.href),
    browser: browserName(userAgent),
    system: systemName(userAgent, maxTouchPoints),
    viewport: `${view.innerWidth}x${view.innerHeight}`,
    language: cleanText(language, 35),
    appVersion: cleanText(appVersion, 80),
    errors: errors.length ? errors : undefined,
  };
  return Object.fromEntries(Object.entries(details).filter(([, value]) => value));
}

export function addError(list, message, at = new Date()) {
  const text = cleanText(message);
  if (!text) return list;
  const entry = { message: text, at: at.toISOString() };
  // One error thrown in a loop must not push the others out.
  return [...list.filter(item => item.message !== text), entry].slice(-maxErrors);
}

export function watchErrors(onChange, target = window) {
  let errors = [];
  const add = message => { errors = addError(errors, message); onChange(errors); };
  const onError = event => add(event.message || "Unknown error");
  const onRejection = event => {
    const reason = event.reason;
    add((typeof reason === "string" ? reason : typeof reason?.message === "string" && reason.message) || "Unhandled promise rejection");
  };
  target.addEventListener("error", onError);
  target.addEventListener("unhandledrejection", onRejection);
  return () => {
    target.removeEventListener("error", onError);
    target.removeEventListener("unhandledrejection", onRejection);
  };
}
