import InboxLayout from "@/components/inbox/InboxLoading";
import DocsLayout from "./loading/DocsLoading";
import SettingsLayout from "./loading/SettingsLoading";
import PullRequestLayout from "./loading/PullRequestsLoading";
import WorkbenchLayout from "./loading/WorkbenchLoading";
import IntegrationLayout from "./loading/IntegrationsLoading";
import AnswersLayout from "./loading/AnswersLoading";
import ResponseLayout from "./loading/ResponsesLoading";
import ProjectLayout from "./loading/ProjectsLoading";
import { Skeleton } from "skullet/react";
import { useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import LoadingHold from "./LoadingHold";
import WorkbenchTabs from "./WorkbenchTabs";
import PageHeader from "./PageHeader";
import { PickerSpace } from "./ProjectPicker";
import "skullet/styles.css";

// Titles match the loaded pages, so the header never changes under the reader.
const routePages = {
  inbox: ["Inbox", "Every response gets an answer."],
  answers: ["Answers", "Everything you’ve told people, and whether it held up."],
  projects: ["Projects", "Loading your projects"],
  responses: ["Responses"],
  integrations: ["Integrations", "Bring feedback summaries to your team, in Slack or your inbox."],
  workbench: ["Workbench", "Turn feedback into action. Track your project’s issues through to completion."],
  run: ["Fix pipeline"],
  "pull-requests": ["Pull requests", "Turn a small feedback issue into a draft you can review."],
  settings: ["Settings", "Manage your account and make the workspace feel like yours."],
  docs: ["Documentation", "Set up the widget, connect your own form, and bring feedback into your workflow."],
};
const pickerPages = ["inbox", "answers", "workbench", "integrations", "pull-requests"];

function ContentLayout({ variant }) {
  if (variant === "inbox") return <InboxLayout />;
  if (variant === "answers") return <AnswersLayout />;
  if (variant === "responses") return <ResponseLayout />;
  if (variant === "integrations") return <IntegrationLayout />;
  if (variant === "workbench") return <WorkbenchLayout />;
  if (variant === "pull-requests" || variant === "run") return <PullRequestLayout detail={variant === "run"} />;
  if (variant === "settings") return <SettingsLayout />;
  if (variant === "docs") return <DocsLayout />;
  return <ProjectLayout />;
}
export function LoadingState({ variant = "projects" }) {
  const { pathname } = useLocation();
  const fullPage = variant === "route" || variant === "auth";
  const page = fullPage ? (pathname.startsWith("/project/") ? "responses" : pathname === "/dashboard" ? "projects" : pathname.split("/")[2]) : variant;
  const metadata = routePages[page];
  if (!metadata) return <LoadingHold><p role="status" className="text-sm text-muted-foreground">Loading page…</p></LoadingHold>;
  const [title, description] = metadata;
  const skeleton = <LoadingHold><Skeleton loading id={`workspace-${page}`} label={`Loading ${title}`}><div className="min-w-0 space-y-6">
    {fullPage && page === "responses" && <PageHeader title={title} description="Loading responses" />}
    <ContentLayout variant={page} />
  </div></Skeleton></LoadingHold>;
  if (!fullPage || page === "responses") return skeleton;
  return <div className="space-y-6">
    {["workbench", "pull-requests"].includes(page) && <WorkbenchTabs value={page} />}
    <PageHeader title={title} description={description} action={page === "projects" ? <Button disabled>Create project</Button> : pickerPages.includes(page) ? <PickerSpace /> : undefined} />
    {skeleton}
  </div>;
}
