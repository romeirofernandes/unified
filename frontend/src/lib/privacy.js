export const updated = "January 2, 2027";
export const intro = "What unified stores, who else handles it, and how it gets deleted.";

export const sections = [
  {
    id: "feedback",
    title: "If you sent feedback",
    text: "You used a form that a team added to their own product. That team decides what the form asks, reads what you send and chooses how long to keep it. We store it for them.",
    items: [
      "We keep your answers, when you sent them, and what the team replied.",
      "If you ask for updates, we keep your email address to send them.",
      "If the team turned it on, the form can also include the page you were on, your browser, system, screen size and language, recent error messages, the part of the page you pointed at, or a screenshot. You can check or leave out page details and screenshots before sending.",
      "We remove long codes and the part after the question mark from page addresses. Screenshots are encrypted.",
      "You get a private link to follow your report. Anyone who has the link can open it.",
    ],
    after: "To see, correct or delete your feedback, ask the team whose product you were using.",
  },
  {
    id: "account",
    title: "If you have an account",
    items: [
      "We keep your email address and your name if you add one. Signing in with Google also gives us your name and photo. Google’s Firebase handles sign-in, so we never see your password.",
      "We keep the projects you create, the answers you give, and the tools you connect. Keys for Slack, Discord and webhooks are encrypted.",
      "If you connect a GitHub repository, we read the files a fix needs, send them to the AI that writes it, and keep encrypted copies for up to 7 days.",
      "If you invite someone, we keep their address until they join or the invite expires after 7 days.",
    ],
  },
  {
    id: "browser",
    title: "What stays in your browser",
    items: [
      "Your sign-in, your theme, whether the sidebar is open, and whether you hid a feedback button.",
      "A random id that remembers your votes on a public page. It isn’t linked to your name.",
      "Google Analytics cookies, which count visits to this website. They are never used on private report links, invites, public project pages, or forms inside other products.",
    ],
  },
  {
    id: "others",
    title: "Who else handles it",
    text: "We don’t sell your information or use it for ads. These services process it so unified can work:",
    items: [
      "Vercel, Render and MongoDB run the website, the server and the database.",
      "Google provides sign-in and website analytics. Forms that use a custom font load it from Google Fonts.",
      "Groq runs the AI that writes summaries, suggested answers and code fixes. Answers to email questions are left out, but anything else someone typed is sent as they wrote it. Voice descriptions of a form are turned into text there, and we don’t keep the recording.",
      "An email provider delivers updates, digests and invites.",
      "Slack, Discord, GitHub and webhooks receive feedback only when a team connects them. We try to remove names and contact details before feedback goes into a pull request.",
    ],
  },
  {
    id: "deletion",
    title: "How long we keep it",
    items: [
      "Responses stay until the team deletes them. A project’s owner can have old ones deleted automatically after 30 days, 90 days, 6 months, 1 year or 2 years.",
      "When responses are deleted, their screenshots, summaries and public quotes are deleted too. Issues the team wrote from them stay.",
      "Screenshots are always deleted after 90 days, and webhook messages after 7.",
      "Network addresses are used to stop spam. We keep a scrambled copy for about two minutes. Our hosts may keep their own logs.",
      "Deleting your account in Settings removes your projects and all their feedback. Your name stays on answers you gave in other people’s projects.",
      "We can’t delete copies already sent to email, Slack, Discord, GitHub or a webhook. Database backups may take longer to clear.",
    ],
  },
  {
    id: "contact",
    title: "Questions",
    text: "Open an issue on GitHub. Issues are public, so leave out anything private and say you’d like to talk privately.",
    link: { label: "Ask on GitHub", href: "https://github.com/romeirofernandes/unified/issues" },
  },
];

/** The address comes from VITE_CONTACT_EMAIL, so nobody's email is kept in the code. Without one, GitHub is the way in. */
export const sectionsWith = (email) => email ? sections.map((section) => section.id === "contact"
  ? { ...section, text: "Email us about anything on this page, or to have something deleted.", link: { label: email, href: `mailto:${email}` } } : section) : sections;
