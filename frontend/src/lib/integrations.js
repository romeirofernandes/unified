const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const often = { hourly: "every hour", daily: "once a day" };
const on = (status) => ({ state: "on", status });
const off = (status) => ({ state: "off", status });
const capital = (text) => text[0].toUpperCase() + text.slice(1);

/** Where a channel's messages end up, or nothing when it isn't connected. */
export function placeOf(channel, settings) {
  if (channel === "email") return settings.emailReady ? settings.emailAddress : "";
  if (channel === "discord") return settings.discordConnected ? "Discord channel" : "";
  return settings.slackConnected ? settings.slackChannel ? `#${settings.slackChannel.replace(/^#/, "")}` : settings.slackWorkspace || "Slack channel" : "";
}

/** The one line that says whether something works, short enough for a list. */
export function statusOf(id, { settings, github, tokens }) {
  if (id === "github") return github ? github.connection ? on(github.connection.repository) : off("No repository yet") : off("Draft pull requests");
  if (id === "editor") return tokens?.length ? on(`${tokens.length} ${tokens.length === 1 ? "token" : "tokens"}`) : off("Not set up");
  if (id === "webhook") {
    const { webhook = {}, webhookConnected } = settings;
    if (!webhookConnected) return off("Not connected");
    if (webhook.error) return { state: "error", status: "Last delivery failed" };
    return webhook.enabled ? on(webhook.host) : off("Paused");
  }
  const state = settings[id] || {};
  if (state.error) return { state: "error", status: "Last one didn’t send" };
  if (id === "recap") return state.enabled ? on(`Every ${weekdays[state.day ?? 1]}`) : off("Off");
  const place = placeOf(id, settings);
  if (!place) return off(id === "email" || (id === "slack" && !settings.slackInstallReady) ? "Not available here" : "Not connected");
  if (!state.enabled) return off(id === "email" ? "Off" : "Paused");
  const cadence = often[state.cadence] || often.daily;
  return on(id === "slack" ? `${place}, ${cadence}` : capital(cadence));
}

/** Opens on a problem first, then on something that works, then on the first choice. */
export function firstToShow(items) {
  return (items.find((item) => item.state === "error") || items.find((item) => item.state === "on") || items[0]).id;
}
