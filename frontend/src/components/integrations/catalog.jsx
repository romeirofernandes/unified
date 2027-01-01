import { Calendar03Icon, SourceCodeIcon, WebhookIcon } from "@hugeicons/core-free-icons";
import GithubMark from "@/components/shared/GithubMark";

export const integrations = {
  slack: { name: "Slack", logo: "/logos/slack.svg" },
  discord: { name: "Discord", logo: "/logos/svgl/discord.svg" },
  email: { name: "Email", logo: "/logos/gmail.svg" },
  webhook: { name: "Webhook", icon: WebhookIcon },
  recap: { name: "Weekly recap", icon: Calendar03Icon },
  github: { name: "GitHub", logo: <GithubMark /> },
  editor: { name: "Code editor", icon: SourceCodeIcon },
};
export const groups = [
  { id: "new", label: "When feedback arrives", items: ["slack", "discord", "email", "webhook"] },
  { id: "week", label: "Once a week", items: ["recap"] },
  { id: "fix", label: "While you fix it", items: ["github", "editor"] },
];
