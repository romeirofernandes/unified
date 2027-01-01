export const siteUrl = "https://unified-feedback.vercel.app";
export function pageMetadata(pathname) {
  const path = pathname.replace(/\/+$/, "") || "/";
  const docs = path === "/docs";
  const privacy = path === "/privacy";
  const publicPage = path === "/" || docs || privacy;
  return {
    title: "unified",
    description: docs ? "Set up the Unified React feedback SDK, configure your widget, connect custom forms, and send feedback digests to Slack or email." : privacy ? "What unified stores, who else handles it, and how it gets deleted." : "Collect feedback inside your React app and give every report an answer: fixed, planned or declined.",
    url: siteUrl + (publicPage ? path === "/" ? "/" : path : "/"),
    robots: publicPage ? "index, follow, max-image-preview:large" : "noindex, follow",
  };
}
/** Pages people reach from a link of their own. */
export const isPrivateLink = (pathname) => /^\/+(?:r|invite|p)(?:\/|$)/i.test(pathname);
