// Sample data for the landing page.
export const reports = [
  {
    id: "export",
    name: "Ava",
    when: "9:14",
    message: "I can’t find the export button on my phone. It’s there on my laptop.",
    outcome: "Fixed",
    reply: "Export was hidden on small screens. It’s in the menu now.",
  },
  {
    id: "digest",
    name: "Jordan",
    when: "Yesterday",
    message: "Could I get the weekly summary on Mondays instead of Fridays?",
    outcome: "Planned",
    reply: "Good idea. You’ll be able to pick the day in the next round.",
  },
  {
    id: "chat",
    name: "Sam",
    when: "Monday",
    message: "Please add a built-in chat so my team can talk in here.",
    outcome: "Declined",
    reply: "We’re leaving chat to the tools your team already uses.",
  },
];

export const steps = [
  { id: "collect", ring: "Reported", lead: "Collect it where it happened.", text: "The form sits inside your app and takes on your colors." },
  { id: "group", ring: "Grouped", lead: "Group it with the others.", text: "Three people hit the same wall. That’s one issue, with every quote attached." },
  { id: "fix", ring: "Fixed", lead: "Fix it, or start from a draft.", text: "Small interface changes can arrive as a pull request. You review it, you merge it." },
  { id: "reply", ring: "Answered", lead: "Tell the people who asked.", text: "The fix ships, and everyone who wanted to know gets an email." },
];
