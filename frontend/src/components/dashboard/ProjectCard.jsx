import { useAuth } from "@/hooks/use-auth";
import { prefetchResource } from "@/lib/resource-cache";
import { preloadPage } from "@/lib/preload-page";
import { Link } from "react-router-dom";
import { Delete01Icon, PencilEdit01Icon } from "@hugeicons/core-free-icons";
import { resolveFormTheme } from "../../../../shared/form-theme.mjs";
import { Button } from "@/components/ui/button";
import IconButton from "@/components/shared/IconButton";

export default function ProjectCard({ project, onEdit, onDelete, onPreview }) {
  const { user } = useAuth();
  const prepare = () => {
    preloadPage(`/project/${project._id}/feedbacks`);
    void prefetchResource(`/feedback/project/${project._id}`, user?.uid).catch(() => {});
  };
  const form = resolveFormTheme(project.appearance);
  const count = project.feedbackCount ?? 0;
  return (
    <article className="relative flex min-h-32 min-w-0 flex-col rounded-xl border border-border bg-card p-4 transition-colors has-[a:hover]:border-foreground/25">
      <div className="flex items-start gap-3">
      {/* The tile wears the form's own button color, so projects are easy to tell apart. */}
      <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-lg text-sm font-semibold uppercase" style={{ background: `color-mix(in oklab, ${form.accent} 16%, transparent)`, color: `color-mix(in oklab, ${form.accent} 72%, var(--foreground))` }}>{[...project.name.trim()][0]}</span>
      <div className="min-w-0 flex-1">
      <h2 className="text-[15px] leading-5">
        <Link
          to={`/project/${project._id}/feedbacks`}
          onPointerEnter={prepare}
          onFocus={prepare}
          className="break-words outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring"
        >
          {project.name}
        </Link>
      </h2>
      {project.description && (
        <p className="mt-0.5 line-clamp-2 text-pretty text-[13px] leading-5 text-muted-foreground">
          {project.description}
        </p>
      )}
      </div>
      </div>
      <div className="mt-auto flex min-h-11 items-end justify-between gap-3 pt-4">
        <p className="pb-1 text-xs tabular-nums text-muted-foreground">
          {count} {count === 1 ? "response" : "responses"}
        </p>
        <div className="relative z-10 -mb-1 -me-1 flex items-center gap-0.5">
          <Button variant="ghost" size="compact" className="h-7 px-2" aria-label={`Preview ${project.name}`} onClick={() => onPreview(project)}>Preview</Button>
          <IconButton icon={PencilEdit01Icon} label={`Edit ${project.name}`} tooltip="Edit" onClick={() => onEdit(project)} />
          <IconButton icon={Delete01Icon} variant="destructive-ghost" label={`Delete ${project.name}`} tooltip="Delete" onClick={() => onDelete(project)} />
        </div>
      </div>
    </article>
  );
}
