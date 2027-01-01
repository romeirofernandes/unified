import { useTheme } from "next-themes";
import { Tooltip } from "@/components/ui/tooltip";

const options = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
];

export default function AppearanceSettings() {
  const { theme, setTheme } = useTheme();
  return (
    <fieldset className="flex min-w-0 flex-1 flex-col gap-3">
      <legend className="mb-3 text-sm font-medium">
        <span className="inline-flex flex-wrap items-center gap-2">
          Workspace theme
          <Tooltip content="Press D anywhere to switch"><kbd className="rounded border border-border bg-background px-1.5 py-0.5 font-mono text-xs text-muted-foreground">D</kbd></Tooltip>
        </span>
      </legend>
      <div className="grid flex-1 gap-3 sm:grid-cols-3">
        {options.map(({ value, label }) => (
          <label key={value} className="group relative flex min-w-0 cursor-pointer">
            <input
              className="peer sr-only"
              type="radio"
              name="workspace-theme"
              value={value}
              checked={theme === value}
              onChange={() => setTheme(value)}
            />
            <span className="flex w-full flex-col overflow-hidden rounded-lg border border-border p-2 transition-colors hover:bg-muted/60 peer-checked:border-fluid-accent peer-checked:ring-1 peer-checked:ring-fluid-accent peer-focus-visible:ring-2 peer-focus-visible:ring-ring">
              <span
                aria-hidden="true"
                className={`flex min-h-20 flex-1 overflow-hidden rounded-md border border-black/10 bg-origin-border ${value === "light" ? "bg-white" : value === "dark" ? "bg-[#141414]" : "bg-linear-to-r from-white from-50% to-[#141414] to-50%"}`}
              >
                <span
                  className={`w-1/4 border-e border-black/10 ${value === "dark" ? "bg-white/5" : "bg-black/5"}`}
                />
                <span className="flex-1 space-y-2 p-3">
                  <span
                    className={`block h-1.5 w-2/3 rounded ${value === "dark" ? "bg-white/35" : "bg-black/25"}`}
                  />
                  <span className="block h-3 rounded bg-fluid-accent/20" />
                </span>
              </span>
              <span className="flex items-center justify-between px-1 pb-0 pt-2 text-sm">
                <span>{label}</span>
                <span
                  aria-hidden="true"
                  className={`size-3 rounded-full border ${theme === value ? "border-fluid-accent bg-fluid-accent" : "border-border"}`}
                />
              </span>
            </span>
          </label>
        ))}
      </div>

    </fieldset>
  );
}
