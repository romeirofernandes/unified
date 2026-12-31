import { Link } from "react-router-dom";
import Brand from "@/components/shared/Brand";
import Drawing from "@/components/shared/Drawing";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="hatch flex min-h-svh flex-col items-center justify-center gap-7 px-5 py-10 text-center text-foreground">
      <Brand />
      <Drawing figure="sorter" name="unified" labels={["Not here", "Nor here", "Nope", "Empty", "Sorry", "Hmm"]} featured={5} title="Page 404" line="We looked everywhere" className="w-full max-w-[360px]" />
      <div>
        <h1 className="text-2xl leading-tight">We couldn’t find that page</h1>
        <p className="mt-2 text-sm text-muted-foreground">The link may have changed, or the page is gone.</p>
      </div>
      <Button asChild><Link to="/">Back to home</Link></Button>
    </main>
  );
}
