import InboxLayout from "@/components/inbox/InboxLoading";
import DocsLayout from "./loading/DocsLoading";
import SettingsLayout from "./loading/SettingsLoading";
import PullRequestLayout from "./loading/PullRequestsLoading";
import WorkbenchLayout from "./loading/WorkbenchLoading";
import IntegrationLayout from "./loading/IntegrationsLoading";
import ResponseLayout from "./loading/ResponsesLoading";
import ProjectLayout from "./loading/ProjectsLoading";
import { Skeleton } from "skullet/react";
import { useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import LoadingHold from "./LoadingHold";
import PageHeader from "./PageHeader";
import { PickerSpace } from "./ProjectPicker";
import "skullet/styles.css";

// Titles match the loaded pages, so the header never changes under the reader.
const routePages = {
  inbox: ["Inbox", "Every response gets an answer."],
  projects: ["Your projects"],
  responses: ["Responses"],
  integrations: ["Integrations", "Send new feedback to Slack or your inbox."],
  workbench: ["Workbench"],
  run: ["Fix pipeline"],
  "pull-requests": ["Pull requests", "Turn a small feedback issue into a draft you can review."],
  settings: ["Settings"],
  docs: ["Documentation"],
};
const pickerPages = ["inbox", "workbench", "integrations", "pull-requests"];

function ContentLayout({ variant }) {
  if (variant === "inbox") return <InboxLayout />;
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
    <PageHeader title={title} description={description} action={page === "projects" ? <Button disabled>Create project</Button> : pickerPages.includes(page) ? <PickerSpace /> : undefined} />
    {skeleton}
  </div>;
}
