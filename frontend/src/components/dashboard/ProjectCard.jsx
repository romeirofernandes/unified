import { useAuth } from "@/hooks/use-auth";
import { prefetchResource } from "@/lib/resource-cache";
import { preloadPage } from "@/lib/preload-page";
import { Link } from "react-router-dom";
import { Delete01Icon, PencilEdit01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import IconButton from "@/components/shared/IconButton";

export default function ProjectCard({ project, onEdit, onDelete, onPreview }) {
  const { user } = useAuth();
  const prepare = () => {
    preloadPage(`/project/${project._id}/feedbacks`);
    void prefetchResource(`/feedback/project/${project._id}`, user?.uid).catch(() => {});
  };
  const count = project.feedbackCount ?? 0;
  return (
    <article className="relative flex min-h-36 min-w-0 flex-col rounded-xl border border-border bg-card p-4 transition-colors has-[a:hover]:border-foreground/25">
      <h2 className="text-[15px] leading-6">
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
        <p className="mt-1 line-clamp-2 text-pretty text-[13px] leading-5 text-muted-foreground">
          {project.description}
        </p>
      )}
      <div className="mt-auto flex min-h-11 items-end justify-between gap-3 pt-3">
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
