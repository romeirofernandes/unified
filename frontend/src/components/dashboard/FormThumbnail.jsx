import { useTheme } from "next-themes";
import { previewThemeStyle } from "../../../../shared/form-theme.mjs";

const line = "rounded-[3px] bg-[var(--uf-border)]";

function Control({ field }) {
  if (field.type === "textarea") return <span className="block h-7 rounded-[4px] border border-[var(--uf-border)] bg-[color-mix(in_srgb,var(--uf-text)_4%,transparent)]" />;
  if (field.type === "slider") return <span className="relative my-1 block h-[3px] rounded-full bg-[var(--uf-border)]"><span className="absolute inset-y-0 start-0 w-3/5 rounded-full bg-[var(--uf-accent)]" /><span className="absolute start-3/5 top-1/2 size-2 -translate-1/2 rounded-full bg-[var(--uf-accent)]" /></span>;
  if (field.type === "mcq") return <span className="flex gap-3">{(field.options || []).slice(0, 3).map((option, index) => <span key={option._id || index} className="flex min-w-0 items-center gap-1"><span className={`size-2 shrink-0 rounded-full border ${index ? "border-[var(--uf-border)]" : "border-[3px] border-[var(--uf-accent)]"}`} /><span className={`${line} h-1 w-6`} /></span>)}</span>;
  return <span className="block h-4 rounded-[4px] border border-[var(--uf-border)] bg-[color-mix(in_srgb,var(--uf-text)_4%,transparent)]" />;
}

/** A small drawing of the project's real form: its own questions, in its own colors. */
export default function FormThumbnail({ project }) {
  const { resolvedTheme } = useTheme();
  const fields = [...(project.fields || [])].sort((a, b) => (b.type === "textarea") - (a.type === "textarea")).slice(0, 2);
  return (
    <div aria-hidden="true" className="hatch h-40 overflow-hidden border-b border-border px-6 pt-6">
      <div
        style={previewThemeStyle(project.appearance, resolvedTheme === "dark" ? "dark" : "light")}
        className="mx-auto flex h-full max-w-[250px] flex-col gap-2.5 rounded-t-xl bg-[var(--uf-surface)] dark:bg-[color-mix(in_srgb,var(--uf-surface)_93%,white)] px-4 pt-3.5 text-[var(--uf-text)] shadow-(--shadow-sheet) transition-transform duration-200 ease-out group-hover/project:-translate-y-1 motion-reduce:transition-none motion-reduce:group-hover/project:translate-y-0"
      >
        {fields.map((field, index) => (
          <span key={field._id || index} className="block space-y-1.5">
            <span className="block truncate text-[10px] leading-3 font-medium">{field.label}</span>
            <Control field={field} />
          </span>
        ))}
        <span className="mt-0.5 block h-5 shrink-0 rounded-[5px] bg-[var(--uf-accent)] text-center text-[9px] leading-5 font-medium text-[var(--uf-accentText)]">Submit feedback</span>
      </div>
    </div>
  );
}
