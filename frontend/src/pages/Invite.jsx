import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import ProtectedRoute from "@/components/ProtectedRoute";
import Brand from "@/components/shared/Brand";
import { ErrorMessage } from "@/components/shared/PageState";
import { Button } from "@/components/ui/button";
import { useApiResource } from "@/hooks/use-api-resource";
import { useAuth } from "@/hooks/use-auth";
import { apiRequest } from "@/lib/api";
import { forgetResource } from "@/lib/resource-cache";

const abilities = { editor: "You’ll be able to answer feedback and change the form.", viewer: "You’ll be able to read feedback and its answers." };

function InviteCard() {
  const { token } = useParams();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { data: invite, error: loadError } = useApiResource(`/invites/${token}`, user?.uid);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function accept() {
    setPending(true); setError("");
    try {
      const { projectId } = await apiRequest(`/invites/${token}/accept`, { uid: user.uid, method: "POST", body: {} });
      forgetResource("/projects", user.uid); forgetResource("/insights/overview", user.uid);
      navigate(`/project/${projectId}/feedbacks`, { replace: true });
    } catch (error) { setError(error.message); setPending(false); }
  }
  async function switchAccount() {
    setPending(true);
    try { await logout(); } catch { setError("Couldn’t sign out. Please try again."); setPending(false); }
  }
  if (loadError) return <><h1 className="text-xl">This invite isn’t available</h1><p className="text-sm leading-6 text-muted-foreground">It may have expired or already been used. Ask the project owner for a new one.</p><Button asChild variant="secondary"><Link to="/dashboard/inbox">Go to your workspace</Link></Button></>;
  if (!invite) return <div role="status" aria-label="Loading invite" className="loading-hold w-full"><div className="shimmer-block h-40 rounded-xl" /></div>;
  return <>
    <h1 className="text-balance text-xl leading-7">{invite.invitedBy} invited you to {invite.projectName}</h1>
    <p className="text-sm leading-6 text-muted-foreground">{invite.emailMatches ? abilities[invite.role] : `This invite went to a different address. You’re signed in as ${user.email}. Use a verified account with the invited email.`}</p>
    <ErrorMessage>{error}</ErrorMessage>
    {invite.emailMatches ? <Button loading={pending} onClick={accept}>Join project</Button> : <Button variant="secondary" loading={pending} onClick={switchAccount}>Use another account</Button>}
  </>;
}

export default function Invite() {
  return <ProtectedRoute><main className="hatch flex min-h-svh flex-col items-center justify-center gap-7 px-5 py-10 text-foreground">
    <Brand />
    <section className="flex w-full max-w-md flex-col items-center gap-4 rounded-2xl border border-border bg-card p-8 text-center"><InviteCard /></section>
  </main></ProtectedRoute>;
}
