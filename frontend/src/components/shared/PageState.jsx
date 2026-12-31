import { Button } from "@/components/ui/button";
import Drawing from "./Drawing";
import { typeClass } from "@/lib/type-scale";
export { LoadingState } from "./LoadingLayouts";

export function ErrorMessage({ children }) {
  return children ? (
    <p
      role="alert"
      className={`${typeClass("body")} rounded-lg bg-destructive-light px-3 py-2.5 text-destructive`}
    >
      {children}
    </p>
  ) : null;
}

/** A failed load: what went wrong, and a way to try again. */
export function LoadError({ children, onRetry }) {
  return children ? (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-destructive-light py-2 pe-2 ps-3">
      <p role="alert" className={`${typeClass("body")} text-destructive`}>{children}</p>
      <Button variant="secondary" size="compact" onClick={onRetry}>Try again</Button>
    </div>
  ) : null;
}

export function EmptyState({ title, description, action, onAction, drawing }) {
  return (
    <div className="px-5 py-16 text-center">
      {drawing && <Drawing {...drawing} className="mx-auto mb-6 w-[260px]" />}
      <h2 className={typeClass("title")}>{title}</h2>
      {description && (
        <p
          className={`${typeClass("body")} mx-auto mt-1.5 max-w-sm text-pretty text-muted-foreground`}
        >
          {description}
        </p>
      )}
      {action && (
        <Button className="mt-5" onClick={onAction}>
          {action}
        </Button>
      )}
    </div>
  );
}
