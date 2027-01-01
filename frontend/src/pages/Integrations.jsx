import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { GithubIcon, SourceCodeIcon } from "@hugeicons/core-free-icons";
import DigestChannel from "@/components/integrations/DigestChannel";
import WebhookCard from "@/components/integrations/WebhookCard";
import WeeklyRecap from "@/components/integrations/WeeklyRecap";
import { IntegrationCard } from "@/components/integrations/parts";
import PageHeader from "@/components/shared/PageHeader";
import { LoadingState, EmptyState, LoadError } from "@/components/shared/PageState";
import ProjectPicker from "@/components/shared/ProjectPicker";
import ToastNotice from "@/components/shared/ToastNotice";
import { Button } from "@/components/ui/button";
import { useApiResource } from "@/hooks/use-api-resource";
import { useAuth } from "@/hooks/use-auth";

const LinkCard = ({ to, action, ...props }) => <IntegrationCard {...props} action={<Button asChild variant="secondary"><Link to={to}>{action}</Link></Button>} />;

// Cards open on their own, so a long one never stretches its neighbours.
const cards = "grid items-start gap-4 @4xl:grid-cols-3";

function ProjectConnections({ project, uid, onNotice }) {
  const { data, loading, error, reload, setData } = useApiResource(`/integrations/${project._id}`, uid);
  if (loading) return <LoadingState variant="integrations" />;
  if (error) return <LoadError onRetry={reload}>{error}</LoadError>;
  if (project.role && project.role !== "owner") {
    const digests = [data.slack?.enabled && "Slack", data.discord?.enabled && "Discord", data.email?.enabled && "email"].filter(Boolean).join(" and ");
    return <EmptyState title="The owner manages these" description={digests ? `New feedback goes out as a digest by ${digests}.` : "No digests are set up for this project yet."} />;
  }
  const shared = { project, settings: data, uid, onSaved: setData, onNotice };
  return <div className="@container space-y-8 pb-10">
    <WeeklyRecap {...shared} />
    <section aria-labelledby="channels" className="space-y-3">
      <h2 id="channels" className="text-sm font-medium text-muted-foreground">Where feedback goes</h2>
      <div className={cards}>{["slack", "discord", "email"].map((channel) => <DigestChannel key={channel} channel={channel} {...shared} />)}</div>
    </section>
    <section aria-labelledby="tools" className="space-y-3">
      <h2 id="tools" className="text-sm font-medium text-muted-foreground">Your tools</h2>
      <div className={cards}>
        <LinkCard icon={GithubIcon} title="GitHub" description="Turn an issue into a draft pull request." to={`/dashboard/pull-requests?project=${project._id}`} action="Open" />
        <LinkCard icon={SourceCodeIcon} title="Code editor" description="Read feedback and suggest answers while you work." to={`/project/${project._id}/setup`} action="Open" />
        <WebhookCard {...shared} />
      </div>
    </section>
  </div>;
}
export default function Integrations() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useApiResource("/projects", user?.uid);
  const [params, setParams] = useSearchParams();
  const [toast, setToast] = useState(() => ({ connected: "Slack connected. Choose your schedule and enable digests.", cancelled: "Slack installation cancelled.", error: "Slack installation failed. Please try again." })[params.get("slack")] || "");
  const dismissToast = useCallback(() => setToast(""), []);
  useEffect(() => {
    if (!params.has("slack")) return;
    const next = new URLSearchParams(params);
    next.delete("slack");
    setParams(next, { replace: true });
  }, [params, setParams]);
  const projects = data || [];
  const project = projects.find((item) => item._id === params.get("project")) || projects[0];
  const selector = project && <ProjectPicker projects={projects} value={project._id} onChange={(value) => setParams({ project: value }, { replace: true })} />;
  return <>
    <PageHeader title="Integrations" description="Send feedback where your team already is." action={selector} />
    <ToastNotice message={toast} onClose={dismissToast} />
    {loading ? <LoadingState variant="integrations" /> : error ? <LoadError onRetry={reload}>{error}</LoadError> : !projects.length ? <EmptyState title="Create a project first" description="Once you have a project, you can connect Slack, Discord, email and more here." /> : <ProjectConnections key={project._id} project={project} uid={user?.uid} onNotice={setToast} />}
  </>;
}
