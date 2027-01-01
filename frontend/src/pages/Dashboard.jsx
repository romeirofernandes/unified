import { forgetProject } from "@/lib/resource-cache";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import ProjectModal from "@/components/dashboard/ProjectModal";
import ProjectCard from "@/components/dashboard/ProjectCard";
import PageHeader from "@/components/shared/PageHeader";
import {
  EmptyState,
  LoadError,
  LoadingState,
} from "@/components/shared/PageState";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { controlClass } from "@/components/shared/FormField";
import { useAuth } from "@/hooks/use-auth";
import { useApiResource } from "@/hooks/use-api-resource";
import { apiRequest } from "@/lib/api";

const searchFrom = 9;

export default function Dashboard() {
  const { user } = useAuth();
  const { data, loading, error, reload, setData } = useApiResource(
    "/projects",
    user?.uid,
  );
  // The cards still work without this, so its errors stay quiet.
  const { data: overview } = useApiResource("/insights/overview", user?.uid);
  const [editing, setEditing] = useState(null);
  const [creating, setCreating] = useState(false);
  const [creationKey, setCreationKey] = useState(0);
  const [deleting, setDeleting] = useState(null);
  const [pending, setPending] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const projects = data || [];
  const [query, setQuery] = useState("");
  const searchable = projects.length >= searchFrom;
  const term = searchable ? query.trim().toLowerCase() : "";
  const matches = term ? projects.filter((project) => project.name.toLowerCase().includes(term)) : projects;
  const [params, setParams] = useSearchParams();

  // Other pages can send someone here to start a project.
  useEffect(() => {
    if (!params.has("new")) return;
    setCreating(true);
    setParams({}, { replace: true });
  }, [params, setParams]);

  function openCreate() {
    setEditing(null);
    setCreationKey((previous) => previous + 1);
    setCreating(true);
  }

  async function createProject(body) {
    const project = await apiRequest("/projects", {
      method: "POST",
      uid: user.uid,
      body,
    });
    setData((previous) => [
      ...(previous || []),
      { ...project, feedbackCount: 0 },
    ]);
  }

  async function saveProject(body) {
    if (!editing) return createProject(body);
    const updated = await apiRequest(`/projects/${editing._id}`, {
      method: "PUT",
      uid: user.uid,
      body,
    });
    setData((previous) =>
      previous.map((project) =>
        project._id === updated._id
          ? { ...updated, feedbackCount: project.feedbackCount ?? 0 }
          : project,
      ),
    );
  }

  async function deleteProject() {
    setPending(true);
    setDeleteError("");
    try {
      await apiRequest(`/projects/${deleting._id}`, {
        method: "DELETE",
        uid: user.uid,
      });
      setData((previous) =>
        previous.filter((project) => project._id !== deleting._id),
      );
      forgetProject(deleting._id, user.uid, { quiet: true });
      setDeleting(null);
    } catch (error) {
      setDeleteError(error.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Projects"
        description={data ? `${projects.length} ${projects.length === 1 ? "project" : "projects"}` : "Loading your projects"}
        action={
          <Button onClick={openCreate} disabled={loading}>
            Create project
          </Button>
        }
      />
      <LoadError onRetry={reload}>{error}</LoadError>
      {loading ? (
        <LoadingState variant="projects" />
      ) : (
        data &&
        (projects.length ? (<>
          {searchable && <input type="search" aria-label="Search projects" maxLength={120} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search projects…" className={`${controlClass} sm:max-w-md [&::-webkit-search-cancel-button]:appearance-none`} />}
          {!matches.length && <p role="status" className="text-sm text-muted-foreground">No projects match “{query.trim()}”.</p>}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {matches.map((project) => (
              <ProjectCard
                key={project._id}
                project={project}
                stats={overview?.projects?.[project._id]}
                onEdit={(project) => {
                  setEditing(project);
                  setCreationKey((previous) => previous + 1);
                  setCreating(true);
                }}
                onDelete={(project) => {
                  setDeleteError("");
                  setDeleting(project);
                }}
              />
            ))}
          </div>
        </>) : (
          <EmptyState
            drawing={{ figure: "switchboard", hub: "unified", apps: ["Website", "App", "Docs", "", "", ""] }}
            title="No projects yet"
            description="Create one, choose your questions and add the widget to your app."
            action="Create project"
            onAction={openCreate}
          />
        ))
      )}
      <ProjectModal
        key={creationKey}
        isOpen={creating}
        onClose={() => setCreating(false)}
        onSubmit={saveProject}
        project={editing}
      />
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="Delete project?"
        description={`“${deleting?.name || ""}” and all its responses, tickets, and PR runs will be permanently deleted.`}
        onConfirm={deleteProject}
        pending={pending}
        error={deleteError}
        confirmLabel="Delete project"
      />
    </>
  );
}
