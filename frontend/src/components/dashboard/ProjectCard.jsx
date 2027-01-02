import { Link, useNavigate } from "react-router-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import { Delete01Icon, MoreHorizontalIcon, PencilEdit01Icon, SourceCodeIcon, UserGroupIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownTrigger, DropdownContent, DropdownSeparator } from "@/components/ui/dropdown";
import { MenuItem } from "@/components/ui/menu-item";
import { useAuth } from "@/hooks/use-auth";
import { ago } from "@/lib/duration";
import { prefetchResource } from "@/lib/resource-cache";
import { preloadPage } from "@/lib/preload-page";
import { menuIcon } from "@/components/shared/menu-icon";
import FormThumbnail from "./FormThumbnail";

const EditIcon = menuIcon(PencilEdit01Icon), SetupIcon = menuIcon(SourceCodeIcon), TeamIcon = menuIcon(UserGroupIcon), DeleteIcon = menuIcon(Delete01Icon);

/** How much of what came in has an answer, and how long the oldest one left has waited. */
function Progress({ responses, stats }) {
  if (!responses) return <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">No responses yet</p>;
  if (stats?.waiting === undefined) return <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">{responses} {responses === 1 ? "response" : "responses"}</p>;
  const { waiting, oldestWaitingAt, overdue } = stats;
  const total = Math.max(responses, waiting);
  return <>
    <p className="mt-0.5 flex items-center gap-2 text-[13px] leading-5"><span aria-hidden="true" className={`size-1.5 shrink-0 rounded-full ${waiting ? "bg-fluid-accent" : "bg-success"}`} /><span className={`truncate ${waiting ? "" : "text-muted-foreground"}`}>{waiting ? `${waiting} waiting for an answer` : "All answered"}</span></p>
    <div aria-hidden="true" className="mt-4 h-1 overflow-hidden rounded-full bg-muted"><div className={`h-full rounded-full ${waiting ? "bg-fluid-accent" : "bg-success"}`} style={{ width: `${((total - waiting) / total) * 100}%` }} /></div>
    <p className="mt-2 flex justify-between gap-3 text-xs leading-4 tabular-nums text-muted-foreground"><span>{total - waiting} of {total} answered</span>{overdue > 0 ? <span className="text-destructive">{overdue} overdue</span> : waiting > 0 && oldestWaitingAt && ago(oldestWaitingAt) !== "Just now" && <span>Oldest, {ago(oldestWaitingAt)}</span>}</p>
  </>;
}

export default function ProjectCard({ project, stats, onEdit, onDelete }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const base = `/project/${project._id}`;
  const responses = project.feedbackCount ?? 0;
  const canEdit = project.role !== "viewer";
  const isOwner = !project.role || project.role === "owner";
  const prepare = () => {
    preloadPage(`${base}/feedbacks`);
    void prefetchResource(`/feedback/project/${project._id}`, user?.uid).catch(() => {});
  };
  const items = [
    canEdit && { icon: EditIcon, label: "Edit form", onSelect: () => onEdit(project) },
    { icon: SetupIcon, label: "Setup", onSelect: () => navigate(`${base}/setup`) },
    { icon: TeamIcon, label: "Team", onSelect: () => navigate(`${base}/team`) },
  ].filter(Boolean);
  return (
    <article className="group/project relative flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card transition-colors has-[a:hover]:border-foreground/25">
      <FormThumbnail project={project} />
      <div className="p-4">
      <div className="-me-1.5 flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] leading-6 font-semibold">
            <Link to={`${base}/feedbacks`} onPointerEnter={prepare} onFocus={prepare} className="block truncate outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring">{project.name}</Link>
          </h2>
        </div>
        <div className="relative z-10">
          <DropdownMenu>
            <DropdownTrigger render={<Button variant="ghost" size="icon-compact" aria-label={`Actions for ${project.name}`}><HugeiconsIcon icon={MoreHorizontalIcon} size={18} aria-hidden="true" /></Button>} />
            <DropdownContent align="end" className="min-w-44">
              {items.map((item, index) => <MenuItem key={item.label} index={index} {...item} />)}
              {isOwner && <DropdownSeparator />}
              {isOwner && <MenuItem index={items.length} icon={DeleteIcon} label="Delete project" className="text-destructive" onSelect={() => onDelete(project)} />}
            </DropdownContent>
          </DropdownMenu>
        </div>
      </div>
      <Progress responses={responses} stats={stats} />
      </div>
    </article>
  );
}
