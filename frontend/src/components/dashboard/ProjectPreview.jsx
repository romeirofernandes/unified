import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/motion/tabs";
import PackageCommands from "@/components/shared/PackageCommands";
import ProjectApi from "./ProjectApi";
import { useState } from "react";
import { usePreviewTheme } from "@/hooks/use-preview-theme";
import PreviewModeToggle from "@/components/projects/PreviewModeToggle";
import FormFont from "../../../../shared/FormFont";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { previewThemeStyle } from "../../../../shared/form-theme.mjs";
import { InputCopy } from "@/components/ui/input-copy";
import { useAuth } from "@/hooks/use-auth";
import PreviewField from "@/components/projects/PreviewField";
import CodeBlock from "@/components/shared/CodeBlock";
import { integrationCode, sdkVersion } from "@/lib/integration-code";
import { Button } from "@/components/ui/button";

export function ProjectPreviewContent({ project, onEdit, isOpen = true }) {
  const { user } = useAuth();
  const [tab, setTab] = useState("preview");
  const [mode, setMode] = usePreviewTheme(isOpen);
  if (!project) return null;
  return (
    <>
        <FormFont appearance={project.appearance} />
        <Tabs value={tab} onValueChange={setTab} variant="underline" className="flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="shrink-0">
          <DialogHeader className="mb-0 gap-0 px-5 pt-5 sm:px-6">
            <div className="flex items-center justify-between gap-3 pe-8"><DialogTitle>{project.name}</DialogTitle>{onEdit && <Button variant="secondary" size="compact" autoFocus onClick={onEdit}>Back to editor</Button>}</div>
            <DialogDescription className="sr-only">Try the form, then add it to your app.</DialogDescription>
          <TabsList aria-label="Project preview and setup" className="mt-2 w-full gap-5 border-b border-border [&>button]:px-0">
            <TabsTrigger value="preview">Preview</TabsTrigger>
            <TabsTrigger value="sdk">React SDK</TabsTrigger>
            <TabsTrigger value="api">Custom form</TabsTrigger>
          </TabsList>
          </DialogHeader>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 sm:p-6">
          <TabsContent value="preview" className="m-0">
          <section className="mx-auto w-full max-w-2xl min-w-0 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[13px] text-muted-foreground">Nothing you enter here is sent.</p>
              <PreviewModeToggle value={mode} onChange={setMode} />
            </div>
            <div
              style={previewThemeStyle(project.appearance, mode)}
              className="space-y-5 rounded-xl border border-[var(--uf-border)] bg-[var(--uf-background)] [&_h3]:font-[inherit] p-5 text-[var(--uf-text)]"
            >
              <h3 style={{ fontFamily: "var(--uf-font)" }} className="text-xl">
                {project.name}
              </h3>
              {project.fields?.map((field) => (
                <PreviewField key={field._id} field={field} theme={mode} />
              ))}
              <button
                type="button"
                disabled
                className="h-10 w-full rounded-lg bg-[var(--uf-accent)] px-4 text-sm font-medium text-[var(--uf-accentText)]"
              >
                Submit feedback
              </button>
            </div>
          </section>
          </TabsContent>
          <TabsContent value="sdk" className="m-0">
          <section className="min-w-0 space-y-4">
            <div className="space-y-1">
              <h3 className="text-sm">Automatic setup</h3>
              <p className="text-pretty text-[13px] leading-5 text-muted-foreground">Installs SDK {sdkVersion} and mounts the widget. SDK 2.2.0 or newer is required.</p>
            </div>
            <PackageCommands automatic projectId={project._id} />
            <div className="space-y-1 border-t border-border pt-6">
              <h3 className="text-sm">Manual setup</h3>
              <p className="text-pretty text-[13px] leading-5 text-muted-foreground">Install the package, then add the component once.</p>
            </div>
            <PackageCommands />
            <CodeBlock
              code={integrationCode({
                projectId: project._id,
                theme: "auto",
              })}
              label="React component"
            />
            <InputCopy
              label="Project ID"
              value={project._id}
            />
          </section>
          </TabsContent>
          <TabsContent value="api" className="m-0"><ProjectApi project={project} uid={user?.uid} /></TabsContent>
          </div>
        </Tabs>
    </>
  );
}

export default function ProjectPreview({ isOpen, onClose, project }) {
  return <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
    <DialogContent className="flex h-[min(900px,calc(100dvh-2rem))] flex-col overflow-hidden bg-background p-0 text-foreground" size="xl">
      <ProjectPreviewContent project={project} isOpen={isOpen} />
    </DialogContent>
  </Dialog>;
}
