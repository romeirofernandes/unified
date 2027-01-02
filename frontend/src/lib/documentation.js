import { integrationCode, setupCommand, sdkVersion } from "./integration-code.js";

const customFormCode = `const response = await fetch("YOUR_BACKEND_URL/api/submissions/YOUR_PROJECT_ID", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Authorization: "Bearer YOUR_SUBMISSION_KEY",
  },
  body: JSON.stringify({
    formAnswers: {
      "QUESTION_ID": "Your answer",
    },
  }),
});
if (!response.ok) throw new Error("Could not send feedback");`;

// Every topic on the docs page, in reading order. `items` are short facts with a name each.
export const groups = [
  { title: "Get started", ids: ["create-project", "install", "integrate", "widget-options", "custom-form", "troubleshooting"] },
  { title: "Use it", ids: ["listen", "answers", "workbench", "public-page", "notifications", "code-editor"] },
];

const topics = {
  "create-project": {
    title: "Create a project",
    description: "A project is one form and everything people say through it. Make one for each app you want to hear from.",
    ordered: true,
    items: [
      { title: "Name it", text: "Use the name of your app, so you can tell projects apart." },
      { title: "Add your questions", text: "Write them by hand, or describe what you want to know with voice or text. Email is included by default." },
      { title: "Make it look like yours", text: "Choose a theme preset, its default mode, and any custom colors." },
    ],
    action: true,
  },
  install: {
    title: "Set up the SDK",
    description: "Run one command in your Vite or Next.js app. It checks your React entry, installs the SDK, adds its stylesheet and mounts the widget.",
    label: "Terminal",
    items: [
      { title: "Look before it changes anything", text: "Add --dry-run to see what it would do first." },
      { title: "Your project ID", text: "Replace YOUR_PROJECT_ID with the one under Setup in your project. The command there already has it filled in." },
      { title: "Versions", text: `This installs SDK ${sdkVersion}. Older widgets need to update to work with this backend. Yarn needs version 2 or newer.` },
    ],
  },
  integrate: {
    title: "Or set it up by hand",
    description: "Skip this if you ran the command. Otherwise install the package, then add the snippet and its stylesheet once.",
    code: integrationCode(),
    label: "App.jsx",
    items: [
      { title: "Your project ID", text: "Replace YOUR_PROJECT_ID with the one under Setup in your project." },
      { title: "Next.js", text: "Mount the widget in a client component. The setup command makes that component for you." },
    ],
  },
  "widget-options": {
    title: "Configure the widget",
    description: "Most of the look lives in your project’s Appearance settings. Pass props when one app needs something different.",
    options: [
      { name: "projectId", values: "your project ID", text: "Required. It is public, so it can sit in your frontend." },
      { name: "apiUrl", values: "a URL", text: "Your backend’s origin. Set it before you deploy, because it defaults to http://localhost:8000." },
      { name: "theme", values: "auto, project, light, dark", text: "auto follows the host app and the system. project uses the mode you saved." },
      { name: "triggerStyle", values: "pill, rounded, icon, text, tab", text: "How the launcher looks. Overrides the project." },
      { name: "position", values: "bottom-left, bottom-right", text: "Where the launcher sits. Overrides the project." },
      { name: "appVersion", values: "text or a number", text: "Sent with page details, so you know which release a report is about." },
      { name: "privateSelector", values: "a CSS selector", text: "Anything else to cover in screenshots and leave out of comments on the page." },
    ],
    items: [
      { title: "Pointing at the page", text: "People can pick the exact button or section they mean and write a comment on it. You get its component name and where it is, ready to copy into your editor. Text inside form fields and private areas is never read." },
      { title: "Page details and screenshots", text: "Both are off until you turn them on in the project editor. People can check or leave out either one before sending." },
      { title: "What screenshots cover", text: "Form fields and frames are covered when the tab is captured. Pictures people upload are not. Add data-unified-private to anything else that should be hidden." },
      { title: "Hiding the launcher", text: "Dragging it onto the delete target hides it on that browser. Clearing site storage brings it back." },
    ],
  },
  "custom-form": {
    title: "Connect your own form",
    description: "Already have a feedback form? Keep it, and send its answers from your server. You don’t need the SDK.",
    code: customFormCode,
    label: "Server · JavaScript",
    items: [
      { title: "Make matching questions", text: "Create them in your project, then open Setup and find Your own form. The example there has your endpoint and question IDs." },
      { title: "Create a submission key", text: "You can come back to copy it, replace it or revoke it. Replacing or revoking it stops the old one." },
      { title: "Keep the key on your server", text: "It can only send responses. It can’t read them or change your project." },
      { title: "Use question IDs, not labels", text: "If you recreate a question it gets a new ID, so update your code when you do." },
      { title: "Send the right kind of answer", text: "Text, email, date and choice answers are strings. Sliders are numbers. Dates use YYYY-MM-DD, and choices use the option’s value." },
      { title: "What comes back", text: "HTTP 201 and the response’s id when it worked. 400 when an answer is invalid or a required one is missing. 401 when the key is wrong or revoked." },
    ],
  },
  troubleshooting: {
    title: "Troubleshoot setup",
    description: "Start with your project ID, the backend address and the SDK version. It’s usually one of those.",
    items: [
      { title: "The setup command fails", text: "It needs Node.js 20.19 or newer, and React 18 or 19 in your app." },
      { title: "The widget won’t load", text: "Check that apiUrl points to a backend people can reach over HTTPS, and that projectId matches the one in Setup. localhost only works on your own machine." },
      { title: "The launcher is missing", text: "It may have been hidden on this browser. Clearing site storage brings it back, along with resetting anything else the site saved." },
      { title: "Your own form gets a 400 or 401", text: "400 means an answer needs checking. 401 means the submission key is wrong or revoked." },
    ],
  },
  listen: {
    title: "Read the conversation",
    description: "Open a project by its name to see everything people sent and a summary of what keeps coming up.",
    items: [
      { title: "Try it yourself", text: "Send a response through the widget in your app. It shows up here straight away." },
      { title: "The summary", text: "It picks out common requests and updates as new responses come in." },
      { title: "How long responses stay", text: "They are kept until you delete them. To clear old ones automatically, open Setup and choose how long to keep them." },
    ],
  },
  answers: {
    title: "Answer every response",
    description: "Open Inbox and mark each response as planned, fixed or declined. Your note is the answer the person reads.",
    items: [
      { title: "They can follow along", text: "Everyone who writes through the widget gets a private link to their report. It shows your answer, any planned date, and what happened along the way." },
      { title: "They get the last word", text: "When something is fixed, they can say whether it works. If it doesn’t, the response comes back to your inbox with their note." },
      { title: "Promises have dates", text: "Give planned work a date. You are reminded before it is due, and again if it passes." },
      { title: "Say it once", text: "When you have answered something similar before, that answer appears with the response so you can use it again." },
      { title: "Bring your team", text: "Open Team in a project to invite people. Editors can answer and change the form. Viewers can only read." },
    ],
  },
  workbench: {
    title: "Turn feedback into work",
    description: "The summary turns repeated requests into issues on your Workbench. Move them along yourself, or let a fix be drafted for you.",
    items: [
      { title: "Issues keep their feedback", text: "Each one links to the responses behind it. Move cards from To do to Done as work goes on." },
      { title: "Draft a fix", text: "Connect a GitHub repository, pick a focused issue, and it opens a draft pull request. Bigger issues are split into steps, each checked and committed on its own." },
      { title: "Ask for proof", text: "Choose the check that runs your tests, and the fix starts with a test that fails before the change and passes after it." },
      { title: "You have the final say", text: "Nothing merges by itself. Review the code first, then mark it shipped once people have it." },
    ],
  },
  "public-page": {
    title: "Show what changed",
    description: "Each project can have a public page with your updates and what you have planned. It is off until you put it online.",
    items: [
      { title: "Updates write themselves", text: "Finished issues are suggested, along with the feedback behind them. Quotes never carry names, and you can edit or remove each one first." },
      { title: "People can vote", text: "Anyone can vote on planned work without an account. A linked item follows its issue on the workbench by itself." },
      { title: "Drafts stay yours", text: "Only your team sees drafts, hidden items and suggestions." },
    ],
  },
  notifications: {
    title: "Send feedback where your team is",
    description: "Open Integrations and choose a project. Get a digest in Slack, Discord or your own email, in any combination.",
    items: [
      { title: "Hourly or daily", text: "Choose for each channel. The first digest covers feedback from after you turn it on, and quiet periods are skipped." },
      { title: "What’s in one", text: "How many responses came in, a short overview, what to act on, and a link to the project. Email answers are left out." },
      { title: "Send a test", text: "Tests use sample content, so nothing real is used up. Pause a channel whenever you like." },
      { title: "The weekly recap", text: "What came in, what you answered and who is still waiting. Choose its day and where it goes." },
      { title: "Anything else", text: "Use a webhook. Requests are signed, so check the signature with the secret shown when you connect." },
    ],
  },
  "code-editor": {
    title: "Work from your code editor",
    description: "Create a token under Setup in your project, then add the configuration shown there to any editor that supports MCP.",
    items: [
      { title: "Read and suggest", text: "Your editor can list and read feedback. With a token that can suggest answers, it can also propose one." },
      { title: "Nothing goes out by itself", text: "Suggestions wait in the inbox until someone on your team accepts them." },
      { title: "One project each", text: "A token works for one project and is shown once. Revoke it to stop its access straight away." },
    ],
  },
};
export const steps = groups.flatMap((group) => group.ids.map((id) => ({ id, ...topics[id] })));

const managers = ["npm", "pnpm", "yarn", "bun"];
const automaticMarkdown = managers.map((manager) => `### ${manager}\n\n\`\`\`sh\n${setupCommand({ manager })}\n\`\`\``).join("\n\n");
const itemMarkdown = ({ title, text }, index, ordered) => `${ordered ? `${index + 1}.` : "-"} **${title}.** ${text}`;
const optionMarkdown = (options) => `| Prop | Takes | What it does |\n| --- | --- | --- |\n${options.map(({ name, values, text }) => `| \`${name}\` | ${values} | ${text} |`).join("\n")}`;
const stepMarkdown = (step) => [
  `## ${step.title}`, step.description,
  step.id === "install" && automaticMarkdown,
  step.code && `\`\`\`${step.label === "Terminal" ? "sh" : "jsx"}\n${step.code}\n\`\`\``,
  step.options && optionMarkdown(step.options),
  step.items.map((item, index) => itemMarkdown(item, index, step.ordered)).join("\n"),
].filter(Boolean).join("\n\n");
export const documentationMarkdown = "# Unified documentation\n\n" + steps.map(stepMarkdown).join("\n\n") + "\n\n## SDK installation\n\n```sh\n# npm\nnpm install unified-sdk\n# pnpm\npnpm add unified-sdk\n# Yarn\nyarn add unified-sdk\n# Bun\nbun add unified-sdk\n```\n\nYarn automatic setup requires Yarn 2 or newer. This backend requires SDK 2.2.0 or newer. Page details, screenshots and report links need 2.4.0. Pointing at the page needs 2.5.0. Replace project placeholders with values from Setup. Keep project submission keys server-side.\n";

