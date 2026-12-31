import { Tabs, TabsList, TabsTrigger } from "@/components/motion/tabs";

export default function PreviewModeToggle({ value, onChange, disabled }) {
  return (
    <Tabs
      value={value}
      onValueChange={onChange}
      variant="segment"
      className="shrink-0"
    >
      <TabsList
        aria-label="Form color mode"
        className="rounded-lg border border-border bg-card p-0.5"
      >
        {["light", "dark"].map((mode) => (
          <TabsTrigger
            key={mode}
            value={mode}
            disabled={disabled}
            className="min-h-7 px-3 pointer-coarse:min-h-10 text-xs capitalize"
          >
            {mode}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
