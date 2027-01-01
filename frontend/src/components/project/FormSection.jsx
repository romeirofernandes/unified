import { useState } from "react";
import ProjectModal from "@/components/dashboard/ProjectModal";
import ProjectFormPreview from "@/components/projects/ProjectFormPreview";
import PageHeader from "@/components/shared/PageHeader";
import { Button } from "@/components/ui/button";
import { usePreviewTheme } from "@/hooks/use-preview-theme";
import { apiRequest } from "@/lib/api";
import { forgetResource } from "@/lib/resource-cache";

const typeLabels = { text: "Short answer", textarea: "Long answer", email: "Email", mcq: "Choice", slider: "Scale", date: "Date" };

export default function FormSection({ project, uid, onSaved }) {
  const [mode, setMode] = usePreviewTheme();
  const [editing, setEditing] = useState(0);
  const [open, setOpen] = useState(false);
  const canEdit = project.role !== "viewer";
  async function save(body) {
    const updated = await apiRequest(`/projects/${project._id}`, { method: "PUT", uid, body });
    onSaved({ ...project, ...updated });
    forgetResource("/projects", uid);
  }
  return <>
    <PageHeader title="Form" description="What people see when they open your widget." action={canEdit && <Button onClick={() => { setEditing((value) => value + 1); setOpen(true); }}>Edit form</Button>} />
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="hatch rounded-xl border border-border p-5 sm:p-10">
        <div className="mx-auto max-w-md">
          <ProjectFormPreview name={project.name} fields={project.fields || []} theme={mode} appearance={project.appearance} shippingUpdatesEnabled={project.shippingUpdatesEnabled} onThemeChange={setMode} />
        </div>
      </div>
      <dl className="divide-y divide-border rounded-xl border border-border bg-card px-5">
        <div className="py-4">
          <dt className="text-[13px] text-muted-foreground">Questions</dt>
          <dd className="mt-2"><ol className="space-y-2">{(project.fields || []).map((field) => <li key={field._id} className="flex items-baseline justify-between gap-4 text-sm"><span className="min-w-0 break-words">{field.label}</span><span className="shrink-0 text-xs text-muted-foreground">{typeLabels[field.type] || field.type}{field.required ? ", required" : ""}</span></li>)}</ol></dd>
        </div>
        {[
          ["Email when it’s fixed", project.shippingUpdatesEnabled],
          ["Point at the page", project.capture?.pins],
          ["Page and browser details", project.capture?.details],
          ["Screenshots", project.capture?.screenshot],
        ].map(([label, on]) => <div key={label} className="flex items-center justify-between gap-4 py-3.5 text-sm"><dt>{label}</dt><dd className={on ? "" : "text-muted-foreground"}>{on ? "On" : "Off"}</dd></div>)}
      </dl>
    </div>
    {canEdit && <ProjectModal key={editing} isOpen={open} onClose={() => setOpen(false)} onSubmit={save} project={project} />}
  </>;
}
