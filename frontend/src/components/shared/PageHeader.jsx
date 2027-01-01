import { typeClass } from "@/lib/type-scale";

// In the workspace the top bar already shows the title, so here it is only for screen readers.
export default function PageHeader({ title, description, action }) {
  return (
    <div className="flex min-h-10 flex-wrap items-center justify-between gap-3">
      <div className="min-w-0 space-y-1">
        <h1 className={`${typeClass("display")} text-balance break-words tracking-[-0.02em] text-foreground in-[.workspace]:sr-only`}>
          {title}
        </h1>
        {description && (
          <p className={`${typeClass("body")} max-w-2xl text-pretty text-muted-foreground`}>
            {description}
          </p>
        )}
      </div>
      {action && (
        <div className="flex flex-wrap items-center gap-2 max-sm:has-[[data-project-picker]]:w-full">
          {action}
        </div>
      )}
    </div>
  );
}
