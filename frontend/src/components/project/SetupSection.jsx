import ProjectApi from "@/components/dashboard/ProjectApi";
import SettingsSection from "@/components/settings/SettingsSection";
import CodeBlock from "@/components/shared/CodeBlock";
import PackageCommands from "@/components/shared/PackageCommands";
import PageHeader from "@/components/shared/PageHeader";
import { InputCopy } from "@/components/ui/input-copy";
import { integrationCode } from "@/lib/integration-code";
import CodeAccess from "./CodeAccess";
import Retention from "./Retention";

export default function SetupSection({ project, uid, onSaved }) {
  const role = project.role || "owner";
  return <>
    <PageHeader title="Setup" description="Add the form to your site, then bring its feedback to where you work." />
    <div className="space-y-6 divide-y divide-border *:pb-6 *:last:pb-0">
      <SettingsSection id="widget" title="React widget" description="One command installs it and adds it to your app.">
        <PackageCommands automatic projectId={project._id} />
      </SettingsSection>
      <SettingsSection id="manual" title="Add it by hand" description="Install the package, then place the component once.">
        <div className="space-y-4">
          <PackageCommands />
          <CodeBlock code={integrationCode({ projectId: project._id, theme: "auto" })} label="React component" />
          <InputCopy label="Project ID" value={project._id} />
        </div>
      </SettingsSection>
      {role === "owner" && <SettingsSection id="custom" title="Your own form" description="Keep your design and send the answers from your server.">
        <ProjectApi project={project} uid={uid} />
      </SettingsSection>}
      {role !== "viewer" && <SettingsSection id="editor" title="Code editor" description="Works with any editor that supports MCP.">
        <CodeAccess project={project} uid={uid} />
      </SettingsSection>}
      {role === "owner" && <SettingsSection id="retention" title="Delete old responses" description="Keep people’s details only as long as you need them.">
        <Retention project={project} uid={uid} onSaved={onSaved} />
      </SettingsSection>}
    </div>
  </>;
}
