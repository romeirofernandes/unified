import { useState } from "react";
import { flushSync } from "react-dom";
import { Link, useNavigate } from "react-router-dom";
import { useTheme } from "next-themes";
import { HugeiconsIcon } from "@hugeicons/react";
import { ComputerIcon, Moon02Icon, Sun03Icon } from "@hugeicons/core-free-icons";
import {
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  EmailAuthProvider,
  GoogleAuthProvider,
} from "firebase/auth";
import { auth } from "@/firebaseConfig";
import FallbackAvatar from "@/components/fallback-avatar";
import { Tabs, TabsList, TabsTrigger } from "@/components/motion/tabs";
import DeleteAccountDialog from "@/components/settings/DeleteAccountDialog";
import { SettingsGroup, SettingsRow } from "@/components/settings/SettingsGroup";
import { controlClass } from "@/components/shared/FormField";
import { ErrorMessage } from "@/components/shared/PageState";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { apiRequest } from "@/lib/api";
import { frames } from "@/lib/theme-switch/effect";
import { switchTheme, upcoming } from "@/lib/theme-switch/switch";

const themes = [["light", "Light", Sun03Icon], ["dark", "Dark", Moon02Icon], ["system", "System", ComputerIcon]];
const column = "contents @4xl:flex @4xl:min-w-0 @4xl:flex-col @4xl:gap-8";
const shortcuts = [
  ["Switch between light and dark", ["D"]],
  ["Next or previous response in the inbox", ["J", "K"]],
  ["Mark planned, fixed or declined", ["1", "2", "3"]],
];

function NameRow({ user, onSaved }) {
  const saved = user?.displayName || "";
  const [name, setName] = useState(saved);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const changed = name.trim() !== saved;
  async function save(event) {
    event.preventDefault();
    if (!changed || pending) return;
    setPending(true); setError("");
    try {
      const { displayName } = await apiRequest("/auth/user", { uid: user.uid, method: "PATCH", body: { displayName: name.trim() } });
      onSaved({ displayName });
      setName(displayName || "");
    } catch (error) { setError(error.message); }
    finally { setPending(false); }
  }
  return <SettingsRow label="Name" htmlFor="settings-name" description="What your teammates see.">
    <form onSubmit={save} className="w-full space-y-2 sm:w-60">
      <div className="flex gap-2">
        <input id="settings-name" maxLength={80} autoComplete="name" placeholder="Your name" value={name} disabled={pending} onChange={(event) => setName(event.target.value)} className={controlClass} />
        {changed && <Button type="submit" className="h-10 shrink-0" loading={pending}>Save</Button>}
      </div>
      <ErrorMessage>{error}</ErrorMessage>
    </form>
  </SettingsRow>;
}

function DeleteAccount({ isGoogleUser }) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function remove(password) {
    if (!isGoogleUser && !password) return setError("Enter your current password to continue.");
    setPending(true); setError("");
    try {
      const current = auth.currentUser;
      if (!current) throw new Error("Your session expired. Sign in again.");
      if (isGoogleUser) await reauthenticateWithPopup(current, new GoogleAuthProvider());
      else await reauthenticateWithCredential(current, EmailAuthProvider.credential(current.email, password));
      await apiRequest("/auth/user", { method: "DELETE", uid: current.uid, token: await current.getIdToken(true) });
      await logout();
      navigate("/", { replace: true });
    } catch (error) {
      setError(["auth/wrong-password", "auth/invalid-credential"].includes(error.code)
        ? "That password didn’t match. Please try again."
        : "Couldn’t delete your account. Please try again.");
    } finally { setPending(false); }
  }

  return <>
    <SettingsRow label="Delete account" description="Removes your account, your projects and all their feedback. This can’t be undone.">
      <Button variant="destructive" onClick={() => { setError(""); setAttempt((value) => value + 1); setOpen(true); }}>Delete account</Button>
    </SettingsRow>
    <DeleteAccountDialog key={attempt} isOpen={open} isGoogleUser={isGoogleUser} onClose={() => setOpen(false)} onConfirm={remove} pending={pending} error={error} />
  </>;
}

export default function Settings() {
  const { user, updateUser } = useAuth();
  const { theme, resolvedTheme, setTheme } = useTheme();
  function chooseTheme(event, choice) {
    const dark = choice === "system" ? window.matchMedia("(prefers-color-scheme: dark)").matches : choice === "dark";
    const apply = () => flushSync(() => setTheme(choice));
    if (dark === upcoming(resolvedTheme === "dark")) apply();
    else switchTheme(event, frames, dark, apply);
  }
  const isGoogleUser = user?.providerData?.some(({ providerId }) => providerId === "google.com");
  const name = user?.displayName || user?.email || "Your account";
  const since = user?.metadata?.creationTime && new Date(user.metadata.creationTime).toLocaleDateString(undefined, { year: "numeric", month: "long" });
  return <div className="@container space-y-10 pb-10 sm:pt-2">
    <h1 className="sr-only">Settings</h1>
    <header className="flex items-center gap-4">
      <FallbackAvatar name={(user?.displayName || user?.email || user?.uid || "Your account").trim().toLowerCase()} size={56} />
      <div className="min-w-0">
        <p className="truncate text-xl leading-7 font-semibold tracking-[-0.02em]">{name}</p>
        <p className="truncate text-sm leading-6 text-muted-foreground">{[user?.displayName && user.email, since && `Here since ${since}`].filter(Boolean).join(" · ")}</p>
      </div>
    </header>

    {/* Wide pages put your account beside the workspace. Narrow ones stack them, with delete at the very end. */}
    <div className="flex flex-col gap-10 @4xl:grid @4xl:grid-cols-2 @4xl:items-start @4xl:gap-6">
    <div className={column}>
    <SettingsGroup title="Account">
      <NameRow user={user} onSaved={updateUser} />
      <SettingsRow label="Email"><span className="break-all text-sm text-muted-foreground">{user?.email}</span></SettingsRow>
      <SettingsRow label="Sign-in"><span className="text-sm text-muted-foreground">{isGoogleUser ? "Google" : "Email and password"}</span></SettingsRow>
    </SettingsGroup>

    <SettingsGroup className="@max-4xl:order-last"><DeleteAccount isGoogleUser={isGoogleUser} /></SettingsGroup>
    </div>

    <div className={column}>
    <SettingsGroup title="Workspace">
      <SettingsRow label="Theme" description="Only changes this browser.">
        <Tabs value={theme || "system"} variant="segment" className="shrink-0">
          <TabsList aria-label="Theme" className="rounded-lg border border-border bg-background p-0.5">
            {themes.map(([value, label, icon]) => <TabsTrigger key={value} value={value} onClick={(event) => chooseTheme(event, value)} className="min-h-8 px-3 text-[13px] pointer-coarse:min-h-10"><span className="inline-flex items-center gap-2"><HugeiconsIcon icon={icon} size={15} strokeWidth={1.7} aria-hidden="true" />{label}</span></TabsTrigger>)}
          </TabsList>
        </Tabs>
      </SettingsRow>
      <SettingsRow label="Emails and channels" description="Digests and the weekly recap are set for each project."><Button asChild variant="secondary"><Link to="/dashboard/integrations">Manage</Link></Button></SettingsRow>
    </SettingsGroup>

    <SettingsGroup title="Keyboard shortcuts" className="max-sm:hidden">
      {shortcuts.map(([label, keys]) => <SettingsRow key={label} label={label} quiet><span className="flex gap-1.5">{keys.map((key) => <kbd key={key} className="grid h-6 min-w-6 place-items-center rounded-md bg-background px-1.5 font-sans text-xs text-muted-foreground shadow-(--shadow-control)">{key}</kbd>)}</span></SettingsRow>)}
    </SettingsGroup>
    </div>
    </div>
  </div>;
}
