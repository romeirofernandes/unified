import { useNavigate } from "react-router-dom";
import { Tabs, TabsList, TabsTrigger } from "@/components/motion/tabs";

/** Issues and the pull requests that fix them are two views of the same work. */
export default function WorkbenchTabs({ value, projectId }) {
  const navigate = useNavigate();
  return <Tabs value={value} onValueChange={(next) => navigate(`/dashboard/${next}${projectId ? `?project=${projectId}` : ""}`)} variant="underline" className="shrink-0">
    <TabsList aria-label="Workbench" className="flex w-full"><TabsTrigger value="workbench">Issues</TabsTrigger><TabsTrigger value="pull-requests">Pull requests</TabsTrigger></TabsList>
  </Tabs>;
}
