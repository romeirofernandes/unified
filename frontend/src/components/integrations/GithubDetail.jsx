import { Link } from "react-router-dom";
import { SettingsGroup, SettingsRow } from "@/components/settings/SettingsGroup";
import { Button } from "@/components/ui/button";
import { integrations } from "./catalog";
import { IntegrationDetail } from "./parts";

export default function GithubDetail({ project, github }) {
  const connection = github?.connection;
  const open = (github?.runs || []).filter((run) => run.prUrl && !["merged", "closed", "shipped"].includes(run.status)).length;
  return <IntegrationDetail logo={integrations.github.logo} title="GitHub" description="Turns an issue from your workbench into a draft pull request. You always review and merge it yourself."
    action={<Button asChild variant={connection ? "secondary" : "primary"}><Link to={`/dashboard/pull-requests?project=${project._id}`}>{connection ? "Open pull requests" : "Connect a repository"}</Link></Button>}>
    {connection && <SettingsGroup title="Repository">
      <SettingsRow label="Name" quiet><span className="break-all text-sm text-muted-foreground">{connection.repository}</span></SettingsRow>
      {connection.defaultBranch && <SettingsRow label="Opens drafts against" quiet><span className="break-all text-sm text-muted-foreground">{connection.defaultBranch}</span></SettingsRow>}
      <SettingsRow label="Open drafts" quiet><span className="text-sm tabular-nums text-muted-foreground">{open}</span></SettingsRow>
    </SettingsGroup>}
  </IntegrationDetail>;
}
