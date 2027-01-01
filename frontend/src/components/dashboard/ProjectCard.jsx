import { Link, useNavigate } from "react-router-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import { Delete01Icon, MoreHorizontalIcon, PencilEdit01Icon, SourceCodeIcon, UserGroupIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownTrigger, DropdownContent, DropdownSeparator } from "@/components/ui/dropdown";
import { MenuItem } from "@/components/ui/menu-item";
import { useAuth } from "@/hooks/use-auth";
import { prefetchResource } from "@/lib/resource-cache";
import { preloadPage } from "@/lib/preload-page";
import FormThumbnail from "./FormThumbnail";

const icon = (source) => function MenuIcon({ size = 16, className }) {
  return <HugeiconsIcon icon={source} size={size} strokeWidth={1.6} className={className} aria-hidden="true" />;
};
const EditIcon = icon(PencilEdit01Icon), SetupIcon = icon(SourceCodeIcon), TeamIcon = icon(UserGroupIcon), DeleteIcon = icon(Delete01Icon);

function Status({ responses, waiting }) {
  if (!responses) return <span className="text-muted-foreground">No responses yet</span>;
  if (waiting === undefined) return <span className="text-muted-foreground">{responses} {responses === 1 ? "response" : "responses"}</span>;
  return waiting
    ? <span className="flex items-center gap-2"><span aria-hidden="true" className="size-1.5 rounded-full bg-fluid-accent" />{waiting} waiting for an answer</span>
    : <span className="flex items-center gap-2 text-muted-foreground"><span aria-hidden="true" className="size-1.5 rounded-full bg-success" />All answered</span>;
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
      <div className="flex items-start gap-2 p-4 pe-2.5">
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] leading-6 font-semibold">
            <Link to={`${base}/feedbacks`} onPointerEnter={prepare} onFocus={prepare} className="block truncate outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring">{project.name}</Link>
          </h2>
          <p className="mt-0.5 text-[13px] leading-5"><Status responses={responses} waiting={stats?.waiting} /></p>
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
    </article>
  );
}
