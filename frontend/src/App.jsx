import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import WorkspaceLayout from "./components/dashboard/WorkspaceLayout";
import RouteLoading from "./components/shared/RouteLoading";
import PageMetadata from "./components/shared/PageMetadata";
import Landing from "./pages/Landing";


const Login = lazy(() => import("./pages/Login"));
const Signup = lazy(() => import("./pages/Signup"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Project = lazy(() => import("./pages/Project"));
const Answers = lazy(() => import("./pages/Answers"));
const Report = lazy(() => import("./pages/Report"));
const PublicPage = lazy(() => import("./pages/PublicPage"));
const Invite = lazy(() => import("./pages/Invite"));
const Inbox = lazy(() => import("./pages/Inbox"));
const Workbench = lazy(() => import("./pages/Workbench"));
const PullRequests = lazy(() => import("./pages/PullRequests"));
const Integrations = lazy(() => import("./pages/Integrations"));
const Settings = lazy(() => import("./pages/Settings"));
const Docs = lazy(() => import("./pages/Docs"));
const Privacy = lazy(() => import("./pages/Privacy"));
const NotFound = lazy(() => import("./pages/NotFound"));

export default function App() {
  return (
    <BrowserRouter>
      <PageMetadata />
      <Suspense fallback={<RouteLoading />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/docs" element={<Docs />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/r/:token" element={<Report />} />
          <Route path="/p/:slug" element={<PublicPage />} />
          <Route path="/invite/:token" element={<Invite />} />
          <Route element={<WorkspaceLayout />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/project/:projectId/:section?" element={<Project />} />
            <Route path="/dashboard/inbox" element={<Inbox />} />
            <Route path="/dashboard/answers" element={<Answers />} />
            <Route path="/dashboard/workbench" element={<Workbench />} />
            <Route path="/dashboard/pull-requests" element={<PullRequests />} />
            <Route path="/dashboard/integrations" element={<Integrations />} />
            <Route path="/dashboard/settings" element={<Settings />} />
            <Route path="/dashboard/docs" element={<Docs />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
