import { prefetchResource } from "@/lib/resource-cache";
import { preloadPage } from "@/lib/preload-page";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  DashboardSquare01Icon,
  InboxIcon,
  Settings01Icon,
  File01Icon,
  ConnectIcon,
  KanbanIcon,
  GitPullRequestIcon,
  CheckListIcon,
  LogOutIcon,
} from "@hugeicons/core-free-icons";
import { useAuth } from "@/hooks/use-auth";
import {
  Sidebar,
  SidebarProvider,
  SidebarHeader,
  SidebarFooter,
  SidebarInset,
  useSidebar,
} from "@/components/ui/sidebar";
import { Tooltip } from "@/components/ui/tooltip";
import { SidebarInsetTopbar } from "@/components/sidebar-app/inset-topbar";
import { Button } from "@/components/ui/button";
import Brand from "@/components/shared/Brand";
import ThemeToggle from "@/components/landing/ThemeToggle";
import FallbackAvatar from "@/components/fallback-avatar";
import { SharedLayoutBg } from "@/components/ui/shared-layout-bg";
import { useApiResource } from "@/hooks/use-api-resource";

const navigation = [
  { path: "/dashboard/inbox", label: "Inbox", icon: InboxIcon },
  { path: "/dashboard/answers", label: "Answers", icon: CheckListIcon },
  { path: "/dashboard/workbench", label: "Workbench", icon: KanbanIcon, keepsProject: true },
  { path: "/dashboard/pull-requests", label: "Pull requests", icon: GitPullRequestIcon, keepsProject: true },
  { path: "/dashboard/integrations", label: "Integrations", icon: ConnectIcon, keepsProject: true },
  { path: "/dashboard", label: "Projects", icon: DashboardSquare01Icon },
  { path: "/dashboard/docs", label: "Documentation", icon: File01Icon, secondary: true },
  { path: "/dashboard/settings", label: "Settings", icon: Settings01Icon, secondary: true },
];
const shownProjects = 5;

/** A long list keeps the open project and the ones with the most waiting, in their usual order. */
function pickProjects(projects, waiting, openId) {
  if (projects.length <= shownProjects) return projects;
  const rank = (project) => (project._id === openId ? Infinity : waiting(project._id));
  const kept = new Set([...projects].sort((a, b) => (rank(a) === rank(b) ? 0 : rank(b) - rank(a))).slice(0, shownProjects));
  return projects.filter((project) => kept.has(project));
}

const linkClass = (active) => `flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring pointer-coarse:h-11 ${active ? "bg-popover font-medium text-foreground shadow-(--shadow-control)" : "text-muted-foreground hover:text-foreground active:bg-active"}`;

function Count({ value, label }) {
  return value > 0 ? <span className="ms-auto shrink-0 text-xs font-normal tabular-nums text-muted-foreground">{value > 99 ? "99+" : value}<span className="sr-only"> {label}</span></span> : null;
}

function NavigationLink({ path, label, icon, keepsProject, count, collapsed }) {
  const { user } = useAuth();
  const { pathname, search } = useLocation();
  const { setOpenMobile } = useSidebar();
  const active = path === "/dashboard" ? pathname === path : pathname.startsWith(path);
  // Workbench, Pull requests and Integrations show one project, so moving between them keeps it.
  const project = keepsProject && new URLSearchParams(search).get("project");
  const prefetch = () => {
    preloadPage(path);
    if (!path.endsWith("/docs") && !path.endsWith("/settings")) void prefetchResource("/projects", user?.uid).catch(() => {});
  };
  const link = (
    <Link
      to={project ? `${path}?project=${encodeURIComponent(project)}` : path}
      onPointerEnter={prefetch}
      onFocus={prefetch}
      aria-current={active ? "page" : undefined}
      aria-label={collapsed ? label : undefined}
      onClick={() => setOpenMobile(false)}
      className={linkClass(active)}
    >
      <HugeiconsIcon icon={icon} size={18} strokeWidth={1.6} aria-hidden="true" className={`shrink-0 ${active ? "text-fluid-accent" : ""}`} />
      {!collapsed && <><span className="truncate">{label}</span><Count value={count} label="waiting" /></>}
    </Link>
  );
  return collapsed ? <Tooltip content={label} side="right">{link}</Tooltip> : link;
}

function ProjectLink({ project, waiting }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const { setOpenMobile } = useSidebar();
  const path = `/project/${project._id}/feedbacks`;
  const active = pathname.startsWith(`/project/${project._id}/`);
  const prefetch = () => {
    preloadPage(path);
    void prefetchResource(`/feedback/project/${project._id}`, user?.uid).catch(() => {});
  };
  return (
    <Link to={path} onPointerEnter={prefetch} onFocus={prefetch} aria-current={active ? "page" : undefined} onClick={() => setOpenMobile(false)} className={`${linkClass(active)} ps-[38px]`}>
      <span className="truncate">{project.name}</span>
      <Count value={waiting} label="waiting" />
    </Link>
  );
}

function WorkspaceNavigation({ collapsed }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const { setOpenMobile } = useSidebar();
  const { data: projects } = useApiResource("/projects", user?.uid);
  const { data: overview } = useApiResource("/insights/overview", user?.uid);
  const waiting = (id) => overview?.projects?.[id]?.waiting || 0;
  const shown = collapsed ? [] : pickProjects(projects || [], waiting, pathname.match(/^\/project\/([^/]+)/)?.[1]);
  const hidden = collapsed ? 0 : (projects || []).length - shown.length;
  const total = (projects || []).reduce((sum, project) => sum + waiting(project._id), 0);
  const item = (entry) => <li key={entry.path}><NavigationLink {...entry} count={entry.label === "Inbox" ? total : 0} collapsed={collapsed} /></li>;
  const list = (children) => <SharedLayoutBg as="ul" inset={0} pillClassName="rounded-lg bg-hover" className="gap-0.5">{children}</SharedLayoutBg>;
  return (
    <nav aria-label="Workspace" className="flex min-h-0 flex-1 flex-col justify-between gap-4 overflow-y-auto overscroll-contain p-2">
      {list([
        ...navigation.filter((entry) => !entry.secondary).map(item),
        // Projects sit under their own page, so the last item can open straight into one.
        ...shown.map((project) => <li key={project._id}><ProjectLink project={project} waiting={waiting(project._id)} /></li>),
        ...(hidden > 0 ? [<li key="more"><Link to="/dashboard" onClick={() => setOpenMobile(false)} className={`${linkClass(false)} ps-[38px]`}>{hidden} more</Link></li>] : []),
      ])}
      {list(navigation.filter((entry) => entry.secondary).map(item))}
    </nav>
  );
}

function AccountRow({ collapsed }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const name = user?.displayName || user?.email || "Your workspace";

  async function handleLogout() {
    setSigningOut(true);
    setError("");
    try {
      await logout();
      navigate("/login", { replace: true });
    } catch {
      setError("Couldn’t sign out. Please try again.");
    } finally {
      setSigningOut(false);
    }
  }

  const avatar = <FallbackAvatar name={(user?.displayName || user?.email || user?.uid || "Your account").trim().toLowerCase()} size={24} />;
  return (
    <SidebarFooter className="border-t border-border p-2">
      {error && <p role="alert" className="px-2 text-xs text-destructive">{error}</p>}
      <div className={`flex items-center gap-2.5 ${collapsed ? "flex-col" : "ps-2"}`}>
        {collapsed ? avatar : (
          <Tooltip content={user?.email || name} side="top">
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              {avatar}
              <p className="min-w-0 truncate text-sm">{name}</p>
            </div>
          </Tooltip>
        )}
        <Tooltip content="Sign out" side={collapsed ? "right" : "top"}>
          <Button variant="ghost" size="icon" className="size-9 shrink-0 pointer-coarse:size-11" aria-label="Sign out" onClick={handleLogout} loading={signingOut}>
            <HugeiconsIcon icon={LogOutIcon} size={18} aria-hidden="true" />
          </Button>
        </Tooltip>
      </div>
    </SidebarFooter>
  );
}

function WorkspaceSidebar() {
  const { isMobile, open } = useSidebar();
  const collapsed = !isMobile && !open;
  const content = (
    <>
      <SidebarHeader className={`h-14 justify-center border-b border-border py-0 ${collapsed ? "items-center px-0" : "px-4"}`}>
        <Brand compact={collapsed} />
      </SidebarHeader>
      <WorkspaceNavigation collapsed={collapsed} />
      <AccountRow collapsed={collapsed} />
    </>
  );
  // Small screens use the slide-over sheet; larger ones keep an icon rail when collapsed.
  return isMobile
    ? <Sidebar className="max-md:hidden!">{content}</Sidebar>
    : <Sidebar collapsible="none" className="h-dvh bg-sidebar" style={{ width: collapsed ? 57 : 232 }}>{content}</Sidebar>;
}

function ProjectCrumb({ projectId }) {
  const { user } = useAuth();
  const { data } = useApiResource(`/projects/${projectId}`, user?.uid);
  return <span className="truncate">{data?.name || "Responses"}</span>;
}

export default function DashboardLayout({ children }) {
  const { pathname } = useLocation();
  const projectId = pathname.match(/^\/project\/([^/]+)/)?.[1];
  const bounded = ["inbox", "answers", "docs", "workbench", "pull-requests", "integrations"].some((page) => pathname.startsWith(`/dashboard/${page}`));
  const parent = projectId ? { to: "/dashboard", label: "Projects" } : null;
  const title =
    navigation.find(
      ({ path }) => path !== "/dashboard" && pathname.startsWith(path),
    )?.label || "Projects";

  return (
    <SidebarProvider
      width="232px"
      className={`workspace ${bounded ? "h-dvh overflow-hidden" : "min-h-svh"} bg-background text-foreground`}
    >
      <a
        href="#workspace-content"
        className="sr-only z-50 rounded-lg bg-background p-3 focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>
      <WorkspaceSidebar />
      <SidebarInset className="relative isolate min-w-0">
        <SidebarInsetTopbar className="workspace-gutter sticky top-0 z-20 h-14 border-b border-border bg-background [&>button:first-child]:-ms-3">
          <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
            <ol className="flex min-w-0 items-center gap-2 text-[15px]">
              {parent && (
                <>
                  <li className="shrink-0">
                    <Link
                      to={parent.to}
                      className="rounded-sm text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {parent.label}
                    </Link>
                  </li>
                  <li aria-hidden="true" className="text-muted-foreground/60">/</li>
                </>
              )}
              <li aria-current="page" className="flex min-w-0 font-medium text-foreground">
                {projectId ? <ProjectCrumb projectId={projectId} /> : title}
              </li>
            </ol>
          </nav>
          <div className="-me-[11px]"><ThemeToggle compact /></div>
        </SidebarInsetTopbar>
        <div
          id="workspace-content"
          tabIndex={-1}
          className={`workspace-gutter w-full py-5 outline-none sm:py-6 ${bounded ? "flex h-[calc(100dvh-3.5rem)] min-h-0 flex-col gap-5 overflow-hidden" : "space-y-6"}`}
        >
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
