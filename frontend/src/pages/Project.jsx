import { Navigate, useNavigate, useParams } from "react-router-dom";
import { Tabs, TabsList, TabsTrigger } from "@/components/motion/tabs";
import FormSection from "@/components/project/FormSection";
import PublicSection from "@/components/project/PublicSection";
import SetupSection from "@/components/project/SetupSection";
import TeamSection from "@/components/project/TeamSection";
import { LoadError } from "@/components/shared/PageState";
import { useApiResource } from "@/hooks/use-api-resource";
import { useAuth } from "@/hooks/use-auth";
import Feedbacks from "./Feedbacks";

const sections = { feedbacks: "Responses", form: "Form", public: "Public page", setup: "Setup", team: "Team" };

export default function Project() {
  const { projectId, section } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data: project, error, reload, setData } = useApiResource(`/projects/${projectId}`, user?.uid);
  if (!sections[section]) return <Navigate to={`/project/${projectId}/feedbacks`} replace />;
  const shared = { project, uid: user?.uid };
  return <>
    <Tabs value={section} onValueChange={(next) => navigate(`/project/${projectId}/${next}`)} variant="underline">
      <TabsList aria-label="Project" className="flex w-full">{Object.entries(sections).map(([value, label]) => <TabsTrigger key={value} value={value}>{label}</TabsTrigger>)}</TabsList>
    </Tabs>
    {section === "feedbacks" ? <Feedbacks />
      : error && !project ? <LoadError onRetry={reload}>{error}</LoadError>
        : !project ? <div role="status" aria-label="Loading project" className="loading-hold"><div className="shimmer-block h-96 rounded-xl" /></div>
          : section === "form" ? <FormSection {...shared} onSaved={setData} />
            : section === "public" ? <PublicSection key={projectId} {...shared} />
            : section === "setup" ? <SetupSection key={projectId} {...shared} onSaved={setData} />
              : <TeamSection key={projectId} {...shared} email={user?.email} />}
  </>;
}
