// Sample data. The whole page follows this one report.
export const report = {
  name: "Ava",
  when: "Tuesday, 9:14",
  message: "I can’t find the export button on my phone. It’s there on my laptop.",
};

export const steps = [
  {
    id: "report",
    title: "Ava tells you, right where it happened",
    text: "A small form sits inside your app and takes on your colors. If you already have a form, keep it and send the answers from your server.",
  },
  {
    id: "issue",
    title: "It turns out she isn’t the only one",
    text: "unified reads the responses and links the ones about the same problem to a single issue. Every quote stays attached, so you can check the reasoning.",
  },
  {
    id: "fix",
    title: "A small fix gets drafted",
    text: "For small interface and docs changes, connect a GitHub repo and unified can open a draft pull request. You review it, and you’re the one who merges.",
  },
  {
    id: "reply",
    title: "Ava hears back",
    text: "Once the fix ships, the people who asked to be told get an email. Nobody has to remember who reported what.",
  },
];

export const outcomes = [
  {
    id: "fixed",
    label: "Fixed",
    message: report.message,
    from: "Ava",
    note: "Export was hidden on small screens. It’s in the menu now, on every device.",
  },
  {
    id: "planned",
    label: "Planned",
    message: "Could I get the weekly summary on Mondays instead of Fridays?",
    from: "Jordan",
    note: "Good idea. Picking the day comes with the next round of digest settings.",
  },
  {
    id: "declined",
    label: "Declined",
    message: "Please add a built-in chat so my team can talk in here.",
    from: "Sam",
    note: "We’re leaving chat to the tools your team already uses. Slack digests cover most of this.",
  },
];
