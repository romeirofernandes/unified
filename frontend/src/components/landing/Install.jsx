import { Link } from "react-router-dom";
import CopyButton from "@/components/shared/CopyButton";
import Drawing from "@/components/shared/Drawing";
import Reveal from "./Reveal";

const svgl = (name) => `/logos/svgl/${name}.svg`;
const logos = [[svgl("react_light"), svgl("react_dark")], svgl("nextjs_icon_dark"), svgl("nodejs"), "/logos/slack.svg", [svgl("github_light"), svgl("github_dark")], "/logos/gmail.svg"];
const command = "npm install unified-sdk";

export default function Install() {
  return (
    <section className="grid lg:grid-cols-2" aria-labelledby="install-title">
      <div className="hatch hatch-framed flex items-center justify-center border-border px-6 py-10 sm:p-14 max-lg:order-2 max-lg:border-t lg:border-r">
        <Drawing figure="switchboard" hub="unified" apps={["React", "Next.js", "Your server", "Slack", "GitHub", "Email"]} logos={logos} className="w-full max-w-[460px]" />
      </div>
      <Reveal className="self-center px-5 py-14 sm:px-8 lg:py-20">
        <h2 id="install-title" className="text-2xl leading-[1.3] tracking-[-0.025em] text-balance">Plug it into what you have</h2>
        <p className="mt-2 max-w-[46ch] text-base leading-[1.6] text-pretty text-muted-foreground">Add the widget to your React app, or keep your own form and send the answers from your server. Slack gets a digest. GitHub gets the drafts.</p>
        <div className="mt-7 flex max-w-[420px] items-center justify-between gap-3 rounded-xl bg-muted py-1.5 pl-4 pr-1.5">
          <code className="min-w-0 overflow-x-auto whitespace-nowrap font-mono text-sm">{command}</code>
          <CopyButton value={command} label="install command" />
        </div>
        <Link className="mt-5 inline-block text-sm font-medium text-foreground underline decoration-ring/50 underline-offset-4 transition-colors duration-150 hover:decoration-ring" to="/docs">See the setup guide</Link>
      </Reveal>
    </section>
  );
}
