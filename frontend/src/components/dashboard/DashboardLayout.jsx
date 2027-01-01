import { prefetchResource } from "@/lib/resource-cache";
import { preloadPage } from "@/lib/preload-page";
import { useState } from "react";
import { useReducedMotion } from "motion/react";
import PixelTrail from "@/components/ui/PixelTrail";
import { GlyphBackground } from "@/components/animate-ui/backgrounds/glyph";
import { useWorkspaceBackground } from "@/hooks/use-workspace-background";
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
  { path: "/dashboard", label: "Projects", icon: DashboardSquare01Icon },
  { path: "/dashboard/workbench", label: "Workbench", icon: KanbanIcon },
  { path: "/dashboard/pull-requests", label: "Pull requests", icon: GitPullRequestIcon },
  { path: "/dashboard/integrations", label: "Integrations", icon: ConnectIcon },
  { path: "/dashboard/docs", label: "Documentation", icon: File01Icon, secondary: true },
  { path: "/dashboard/settings", label: "Settings", icon: Settings01Icon, secondary: true },
];

function NavigationLink({ path, label, icon, collapsed }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const { setOpenMobile } = useSidebar();
  const active =
    path === "/dashboard"
      ? pathname === path || pathname.startsWith("/project/")
      : pathname.startsWith(path);
  const prefetch = () => {
    preloadPage(path);
    if (!path.endsWith("/docs") && !path.endsWith("/settings")) void prefetchResource("/projects", user?.uid).catch(() => {});
  };
  const link = (
    <Link
      to={path}
      onPointerEnter={prefetch}
      onFocus={prefetch}
      aria-current={active ? "page" : undefined}
      aria-label={collapsed ? label : undefined}
      onClick={() => setOpenMobile(false)}
      className={`flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring pointer-coarse:h-11 ${active ? "bg-popover font-medium text-foreground shadow-(--shadow-control)" : "text-muted-foreground hover:text-foreground active:bg-active"}`}
    >
      <HugeiconsIcon icon={icon} size={18} strokeWidth={1.6} aria-hidden="true" className={`shrink-0 ${active ? "text-fluid-accent" : ""}`} />
      {!collapsed && <span className="truncate">{label}</span>}
    </Link>
  );
  return collapsed ? <Tooltip content={label} side="right">{link}</Tooltip> : link;
}

function WorkspaceNavigation({ collapsed }) {
  const group = (items) => (
    <SharedLayoutBg as="ul" inset={0} pillClassName="rounded-lg bg-hover" className="gap-0.5">
      {items.map((item) => (
        <li key={item.path}><NavigationLink {...item} collapsed={collapsed} /></li>
      ))}
    </SharedLayoutBg>
  );
  return (
    <nav aria-label="Workspace" className="flex min-h-0 flex-1 flex-col justify-between gap-4 overflow-y-auto overscroll-contain p-2">
      {group(navigation.filter((item) => !item.secondary))}
      {group(navigation.filter((item) => item.secondary))}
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
  const reducedMotion = useReducedMotion();
  const [background] = useWorkspaceBackground();
  const Background = background === "glyph" ? GlyphBackground : "div";
  const { pathname } = useLocation();
  const projectId = pathname.match(/^\/project\/([^/]+)/)?.[1];
  const bounded = pathname.startsWith("/dashboard/inbox") || pathname.startsWith("/dashboard/docs") || pathname.startsWith("/dashboard/workbench");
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
        <Background
          className="relative isolate flex min-h-0 w-full flex-1 flex-col [&>canvas]:-z-10 [&>canvas]:opacity-45 dark:[&>canvas]:opacity-40"
          style={{ overflow: "visible" }}
          {...(background === "glyph" ? { viewport: true, fontSize: 12 } : {})}
        >
          {background === "cursor" && reducedMotion === false && (
            <PixelTrail
              gridSize={80}
              trailSize={0.05}
              maxAge={400}
              interpolate={3}
              color="var(--fluid-accent)"
              gooeyFilter={false}
              gap={0.15}
              shine={0.25}
              glow={0.12}
              dpr={1}
              className="opacity-45 saturate-125 dark:opacity-40"
              style={{ position: "absolute", inset: 0, zIndex: -1 }}
            />
          )}
          <SidebarInsetTopbar className="workspace-gutter sticky top-0 z-20 h-14 border-b border-border bg-background [&>button:first-child]:-ms-3">
            <nav aria-label="Breadcrumb" className="min-w-0 flex-1">
              <ol className="flex min-w-0 items-center gap-2 text-[15px]">
                {projectId && (
                  <>
                    <li className="shrink-0">
                      <Link
                        to="/dashboard"
                        className="rounded-sm text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        Projects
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
        </Background>
      </SidebarInset>
    </SidebarProvider>
  );
}
