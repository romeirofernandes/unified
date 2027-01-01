import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowLeft02Icon } from "@hugeicons/core-free-icons";
import { groups, integrations } from "@/components/integrations/catalog";
import DigestChannel from "@/components/integrations/DigestChannel";
import GithubDetail from "@/components/integrations/GithubDetail";
import IntegrationList from "@/components/integrations/IntegrationList";
import { IntegrationDetail } from "@/components/integrations/parts";
import WebhookDetail from "@/components/integrations/WebhookDetail";
import WeeklyRecap from "@/components/integrations/WeeklyRecap";
import CodeAccess from "@/components/project/CodeAccess";
import PageHeader from "@/components/shared/PageHeader";
import { LoadingState, EmptyState, LoadError } from "@/components/shared/PageState";
import ProjectPicker from "@/components/shared/ProjectPicker";
import { Button } from "@/components/ui/button";
import { useApiResource } from "@/hooks/use-api-resource";
import { useAuth } from "@/hooks/use-auth";
import { firstToShow, statusOf } from "@/lib/integrations";

const slackResult = {
  connected: () => toast.success("Slack connected. Choose a channel and switch digests on.", { id: "slack" }),
  cancelled: () => toast("Slack installation cancelled.", { id: "slack" }),
  error: () => toast.error("Slack installation failed. Please try again.", { id: "slack" }),
};

function Connections({ project, uid, item, onOpen }) {
  const { data: settings, setData } = useApiResource(`/integrations/${project._id}`, uid);
  // The list is useful without these two, so a slow or failed answer never holds it up.
  const { data: github } = useApiResource(`/pull-requests/${project._id}`, uid);
  const { data: access } = useApiResource(`/tokens/${project._id}`, uid);
  const live = { settings, github, tokens: access?.tokens };
  const shown = groups.map((group) => ({ ...group, items: group.items.map((id) => ({ id, ...integrations[id], ...statusOf(id, live) })) }));
  const explicit = Object.hasOwn(integrations, item || "");
  // Chosen once, so disconnecting something never moves you somewhere else.
  const [first] = useState(() => firstToShow(shown.flatMap((group) => group.items)));
  const selectedId = explicit ? item : first;
  const shared = { project, settings, uid, onSaved: setData };
  return <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-card lg:flex-row">
    <section aria-label="All integrations" className={`min-h-0 min-w-0 flex-1 flex-col lg:flex lg:w-[300px] lg:flex-none lg:border-e lg:border-border ${explicit ? "hidden" : "flex"}`}>
      <IntegrationList groups={shown} selectedId={selectedId} explicit={explicit} onSelect={onOpen} />
    </section>
    <section aria-label={integrations[selectedId].name} className={`min-h-0 min-w-0 flex-1 flex-col lg:flex ${explicit ? "flex" : "hidden"}`}>
      <header className="flex min-h-12 shrink-0 items-center border-b border-border px-2 lg:hidden"><Button variant="ghost" size="icon" aria-label="Back to integrations" onClick={() => onOpen("")}><HugeiconsIcon icon={ArrowLeft02Icon} size={18} strokeWidth={1.6} aria-hidden="true" /></Button></header>
      <div key={selectedId} className="flex min-h-0 flex-1 flex-col motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200">
        {selectedId === "recap" ? <WeeklyRecap {...shared} onOpen={onOpen} />
          : selectedId === "webhook" ? <WebhookDetail {...shared} />
            : selectedId === "github" ? <GithubDetail project={project} github={github} />
              : selectedId === "editor" ? <IntegrationDetail icon={integrations.editor.icon} title="Code editor" description="Lets the assistant in your editor read feedback and suggest answers while you work."><CodeAccess project={project} uid={uid} intro={false} /></IntegrationDetail>
                : <DigestChannel channel={selectedId} {...shared} />}
      </div>
    </section>
  </div>;
}

function ProjectConnections(props) {
  const { project, uid } = props;
  const { data, loading, error, reload } = useApiResource(`/integrations/${project._id}`, uid);
  if (loading) return <LoadingState variant="integrations" />;
  if (error && !data) return <LoadError onRetry={reload}>{error}</LoadError>;
  if (project.role && project.role !== "owner") {
    const digests = [data.slack?.enabled && "Slack", data.discord?.enabled && "Discord", data.email?.enabled && "email"].filter(Boolean).join(" and ");
    return <EmptyState title="The owner manages these" description={digests ? `New feedback goes out as a digest by ${digests}.` : "No digests are set up for this project yet."} />;
  }
  return <Connections {...props} />;
}

export default function Integrations() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useApiResource("/projects", user?.uid);
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    if (!params.has("slack")) return;
    slackResult[params.get("slack")]?.();
    const next = new URLSearchParams(params);
    next.delete("slack");
    next.set("item", "slack");
    setParams(next, { replace: true });
  }, [params, setParams]);
  const projects = data || [];
  const project = projects.find((item) => item._id === params.get("project")) || projects[0];
  const item = params.get("item");
  const go = (project, item) => setParams({ project, ...(item && { item }) });
  const selector = project && <ProjectPicker projects={projects} value={project._id} triggerClassName="bg-card hover:bg-card" onChange={(value) => go(value, item)} />;
  return <>
    <PageHeader title="Integrations" description="Send feedback where your team already is." action={selector} />
    {loading ? <LoadingState variant="integrations" /> : error ? <LoadError onRetry={reload}>{error}</LoadError> : !projects.length ? <EmptyState title="Create a project first" description="Once you have a project, you can connect Slack, Discord, email and more here." /> : <ProjectConnections key={project._id} project={project} uid={user?.uid} item={item} onOpen={(next) => go(project._id, next)} />}
  </>;
}
