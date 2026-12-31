import LauncherAppearance from "./LauncherAppearance";
import fonts from "../../../../shared/form-fonts.json";
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { useState } from "react";
import OptionTiles from "@/components/shared/OptionTiles";
import { Button } from "@/components/ui/button";
import AppearanceColorPicker from "./AppearanceColorPicker";
import {
  colorTokens,
  contrastRatio,
  formPresets,
  resolveFormTheme,
} from "../../../../shared/form-theme.mjs";

const tokenLabels = {
  accent: "Accent",
  background: "Background",
  surface: "Inputs",
  text: "Text",
  muted: "Secondary text",
  border: "Borders",
};
export default function FormAppearance({ appearance, onChange, mode }) {
  const [customize, setCustomize] = useState(false);
  const [token, setToken] = useState("accent");
  const palette = resolveFormTheme(appearance, mode);
  return (
    <div className="space-y-7">
      <div className="space-y-2">
        <p id="form-font-label" className="text-sm font-medium">
          Font
        </p>
        <Select
          value={appearance.font || "Inter"}
          onValueChange={(font) => onChange({ ...appearance, font })}
        >
          <SelectTrigger aria-labelledby="form-font-label" className="h-10 w-full bg-card" />
          <SelectContent>
            {fonts.map((font) => (
              <SelectItem key={font} value={font}>
                {font}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-3">
        <p id="form-preset-label" className="text-sm font-medium">Theme</p>
        <OptionTiles
          labelledBy="form-preset-label"
          className="grid-cols-2 sm:grid-cols-3"
          options={formPresets.map((preset) => ({ value: preset.id, label: preset.label, preset }))}
          value={appearance.preset}
          onChange={(preset) => onChange({ ...appearance, preset, colors: {} })}
          renderPreview={({ preset }) => ["light", "dark"].map((theme) => (
            <span
              key={theme}
              className="flex h-11 flex-1 items-center justify-center"
              style={{ background: preset[theme].background }}
            >
              <span className="h-2 w-7 rounded-sm" style={{ background: preset[theme].accent }} />
            </span>
          ))}
        />
      </div>
      <div className="space-y-4 border-t border-border pt-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-medium">Colors for {mode} mode</h3>
            <Button
              variant="secondary"
              size="compact"
              aria-expanded={customize}
              onClick={() => setCustomize((value) => !value)}
            >
              {customize ? "Done" : "Customize"}
            </Button>
          </div>
          {customize && (
            <>
              <div
                className="grid grid-cols-2 gap-2"
                role="group"
                aria-label="Color to edit"
              >
                {colorTokens.map((key) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={key === token}
                    onClick={() => setToken(key)}
                    className={`flex min-h-10 items-center gap-2 rounded-lg border px-3 text-left text-[13px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring ${key === token ? "border-fluid-accent bg-fluid-accent/10" : "border-border hover:border-foreground/25"}`}
                  >
                    <span
                      aria-hidden="true"
                      className="size-4 shrink-0 rounded-sm border border-border"
                      style={{ background: palette[key] }}
                    />
                    {tokenLabels[key]}
                  </button>
                ))}
              </div>
              <AppearanceColorPicker
                key={`${mode}-${token}`}
                label={tokenLabels[token]}
                mode={mode}
                value={palette[token]}
                onChange={(value) =>
                  onChange({
                    ...appearance,
                    colors: {
                      ...appearance.colors,
                      [mode]: { ...appearance.colors?.[mode], [token]: value },
                    },
                  })
                }
              />
              {contrastRatio(palette.text, palette.background) < 4.5 && (
                <p role="status" className="text-xs text-destructive">
                  The text and background have low contrast. Use a lighter or
                  darker text color.
                </p>
              )}
              <Button
                variant="ghost"
                size="compact"
                onClick={() =>
                  onChange({
                    ...appearance,
                    colors: { ...appearance.colors, [mode]: {} },
                  })
                }
              >
                Reset {mode} colors
              </Button>
            </>
          )}
        </div>
      <LauncherAppearance appearance={appearance} onChange={onChange} mode={mode} />
    </div>
  );
}
