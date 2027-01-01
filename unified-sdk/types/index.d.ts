import type { ComponentType } from "react";
export interface UnifiedFeedbackProps {
  projectId: string;
  /** API origin for your Unified backend. Required outside local development. */
  apiUrl?: string;
  triggerStyle?: "pill" | "rounded" | "icon" | "text" | "tab";
  position?: "bottom-left" | "bottom-right";
  /** Auto follows the host app and OS. Project uses the saved project mode. */
  theme?: "auto" | "project" | "light" | "dark";
  /** Sent with the page and browser details when the project collects them. */
  appVersion?: string | number;
  /** CSS selector for anything else to cover in screenshots, besides form fields and [data-unified-private]. */
  privateSelector?: string;
}
export declare const UnifiedFeedback: ComponentType<UnifiedFeedbackProps>;
