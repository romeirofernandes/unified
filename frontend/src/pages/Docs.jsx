import { useLocation } from "react-router-dom";
import DocsPage from "@/components/docs/DocsPage";
import Navbar from "@/components/landing/Navbar";

export default function Docs() {
  const { pathname } = useLocation();
  if (pathname.startsWith("/dashboard")) return <DocsPage />;
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background text-foreground">
      <Navbar />
      <main className="mx-auto flex min-h-0 w-full max-w-[1296px] flex-1 flex-col gap-6 px-5 py-8 sm:px-8 lg:px-12">
        <DocsPage />
      </main>
    </div>
  );
}
