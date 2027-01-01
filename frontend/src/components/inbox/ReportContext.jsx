import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { apiRequest } from "@/lib/api";

const rows = { page: "Page", browser: "Browser", system: "System", viewport: "Window", language: "Language", appVersion: "App version" };

function Screenshot({ path, uid }) {
  const [url, setUrl] = useState("");
  const [problem, setProblem] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let link = "";
    const controller = new AbortController();
    setUrl(""); setProblem("");
    // The picture needs the sign-in header, so it can't be a plain image address.
    apiRequest(path, { uid, blob: true, signal: controller.signal }).then(
      (blob) => { if (controller.signal.aborted) return; link = URL.createObjectURL(blob); setUrl(link); },
      (error) => { if (!controller.signal.aborted) setProblem(error.status === 404 ? "gone" : "failed"); },
    );
    return () => { controller.abort(); if (link) URL.revokeObjectURL(link); };
  }, [path, uid, attempt]);
  if (problem === "failed") return <div className="space-y-2"><p className="text-[13px] leading-5 text-muted-foreground">The screenshot didn’t load.</p><Button variant="secondary" size="compact" onClick={() => setAttempt((value) => value + 1)}>Try again</Button></div>;
  if (problem) return <p className="text-[13px] leading-5 text-muted-foreground">The screenshot has been deleted. Pictures are kept for 90 days.</p>;
  if (!url) return <div role="status" aria-label="Loading screenshot" className="loading-hold"><div className="shimmer-block h-32 rounded-lg" /></div>;
  return <>
    <button type="button" aria-label="Open screenshot" onClick={() => setOpen(true)} className="block w-full cursor-zoom-in overflow-hidden rounded-lg border border-border outline-none transition-colors hover:border-foreground/25 focus-visible:ring-2 focus-visible:ring-ring"><img src={url} alt="" className="h-32 w-full object-cover object-top" /></button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent size="xl" className="max-h-[calc(100dvh-2rem)] overflow-y-auto bg-card p-5 text-foreground"><DialogHeader><DialogTitle>Screenshot</DialogTitle><DialogDescription>Sent by the reporter. It can show private details, so share it with care.</DialogDescription></DialogHeader><img src={url} alt="What the reporter saw" className="mx-auto max-w-full rounded-lg border border-border" /></DialogContent></Dialog>
  </>;
}

/** Where the reporter was when they wrote this. */
export default function ReportContext({ item, projectId, uid }) {
  const { context, hasScreenshot } = item;
  if (!context && !hasScreenshot) return null;
  return <div className="space-y-4">
    {hasScreenshot && <Screenshot path={`/context/${projectId}/${item._id}/screenshot`} uid={uid} />}
    {context && <dl className="space-y-4">{Object.entries(rows).filter(([key]) => context[key]).map(([key, label]) => <div key={key} className="min-w-0 space-y-1"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="break-words text-sm leading-6">{context[key]}</dd></div>)}</dl>}
    {context?.errors?.length > 0 && <div className="space-y-1.5"><p className="text-xs text-muted-foreground">Errors on the page</p><ul className="space-y-1.5">{context.errors.map((entry, index) => <li key={index} className="break-words rounded-md bg-muted px-2.5 py-1.5 font-mono text-xs leading-5">{entry.message}</li>)}</ul></div>}
  </div>;
}
