import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ViewIcon, ViewOffSlashIcon } from "@hugeicons/core-free-icons";
import { useAuth } from "@/hooks/use-auth";
import FormField from "@/components/shared/FormField";
import Brand from "@/components/shared/Brand";
import ThemeToggle from "@/components/landing/ThemeToggle";
import Drawing from "@/components/shared/Drawing";
import IconButton from "@/components/shared/IconButton";
import { ErrorMessage } from "@/components/shared/PageState";
import { Spinner } from "@/components/ui/spinner";
import {
  tactileButtonBase,
  tactilePrimaryButton,
  tactileSecondaryButton,
} from "@/components/landing/buttonStyles";

export default function AuthForm({ mode }) {
  const isSignup = mode === "signup";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(null);
  const { login, signup, loginWithGoogle } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  async function authenticate(provider) {
    if (pending) return;
    setError("");
    setPending(provider);
    try {
      if (provider === "google") await loginWithGoogle();
      else await (isSignup ? signup(email, password) : login(email, password));
      const destination = location.state?.from;
      navigate(
        destination
          ? `${destination.pathname || "/dashboard"}${destination.search || ""}${destination.hash || ""}`
          : "/dashboard/inbox",
        { replace: true },
      );
    } catch {
      setError(
        provider === "google"
          ? "Google sign-in didn’t finish. Try again."
          : isSignup
            ? "We couldn’t create your account. Check your details and try again."
            : "We couldn’t sign you in. Check your email and password and try again.",
      );
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="grid min-h-svh bg-background text-foreground lg:grid-cols-2">
      <div className="flex min-w-0 flex-col">
        <header className="flex h-16 items-center justify-between px-5 sm:px-8">
          <Brand />
          <ThemeToggle compact />
        </header>
        <main className="grid flex-1 place-items-center px-5 pb-20 pt-6 sm:px-8">
          <section aria-labelledby="auth-title" className="w-full max-w-[360px] space-y-6">
            <div className="space-y-1.5">
              <h1 id="auth-title" className="text-2xl leading-tight tracking-[-0.025em]">
                {isSignup ? "Create your account" : "Welcome back"}
              </h1>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {isSignup ? "Your first form takes a few questions, then you can start answering." : "Sign in and see who’s waiting to hear back."}
              </p>
            </div>

            <ErrorMessage>{error}</ErrorMessage>

            <form
              onSubmit={(event) => {
                event.preventDefault();
                authenticate("email");
              }}
              className="space-y-5"
            >
              <FormField
                label="Email address"
                name="email"
                type="email"
                autoComplete="email"
                inputMode="email"
                autoCapitalize="none"
                spellCheck="false"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                disabled={!!pending}
                required
              />

              <div className="relative min-w-0">
                <FormField
                  label="Password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={isSignup ? "new-password" : "current-password"}
                  minLength={isSignup ? 6 : undefined}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  disabled={!!pending}
                  required
                  className="pr-14"
                />
                <span className="absolute bottom-1.5 right-1.5 pointer-coarse:bottom-0 pointer-coarse:right-0">
                  <IconButton
                    icon={showPassword ? ViewOffSlashIcon : ViewIcon}
                    label={showPassword ? "Hide password" : "Show password"}
                    disabled={!!pending}
                    onClick={() => setShowPassword((visible) => !visible)}
                  />
                </span>
              </div>

              {isSignup && (
                <p className="-mt-2 text-sm leading-relaxed text-muted-foreground">
                  Use at least 6 characters for your password.
                </p>
              )}

              <button
                type="submit"
                className={`${tactileButtonBase} ${tactilePrimaryButton} h-10 w-full px-5 text-[14px]`}
                disabled={!!pending}
              >
                {pending === "email" && <Spinner className="size-4" />}
                {pending === "email"
                  ? isSignup
                    ? "Creating account…"
                    : "Signing in…"
                  : isSignup
                    ? "Create account"
                    : "Sign in"}
              </button>
            </form>

            <div
              className="flex items-center gap-4 text-muted-foreground"
              aria-hidden="true"
            >
              <span className="h-px flex-1 bg-border" />
              <span className="text-xs">or</span>
              <span className="h-px flex-1 bg-border" />
            </div>

            <button
              type="button"
              className={`${tactileButtonBase} ${tactileSecondaryButton} h-10 w-full px-5 text-[14px]`}
              onClick={() => authenticate("google")}
              disabled={!!pending}
            >
              {pending === "google" ? <Spinner className="size-4" /> : <img className="size-5" src="/google.svg" alt="" aria-hidden="true" />}
              {pending === "google"
                ? "Connecting to Google…"
                : "Continue with Google"}
            </button>

            <p className="text-center text-sm leading-relaxed text-muted-foreground">
              {isSignup ? "Already have an account? " : "New to unified? "}
              <Link
                className="rounded-sm font-medium text-foreground underline decoration-ring/50 underline-offset-4 transition-colors hover:decoration-ring"
                to={isSignup ? "/login" : "/signup"}
                state={location.state}
              >
                {isSignup ? "Sign in" : "Create an account"}
              </Link>
            </p>
            {isSignup && <p className="text-center text-[13px] leading-5 text-muted-foreground">
              See what we store on the <Link className="rounded-sm underline decoration-ring/50 underline-offset-4 transition-colors hover:decoration-ring" to="/privacy">privacy page</Link>.
            </p>}
          </section>
        </main>
      </div>
      <aside className="hatch hidden place-items-center border-l border-border p-10 lg:grid" aria-hidden="true">
        <Drawing figure="computer" prompt="Any news on my report?" answer={isSignup ? "Yes. Somebody finally wrote back." : "Yes. You have a reply."} brand="unified" className="w-full max-w-[520px]" />
      </aside>
    </div>
  );
}
