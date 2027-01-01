import { Checkbox } from "@/components/motion/checkbox";
import { projectDraftKey } from "@/lib/project-draft";
import { useTheme } from "next-themes";
import { usePreviewTheme } from "@/hooks/use-preview-theme";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/motion/tabs";
import { lazy, Suspense, useEffect, useId, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import FormField from "@/components/shared/FormField";
import ProjectFormPreview from "@/components/projects/ProjectFormPreview";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon } from "@hugeicons/core-free-icons";
import FieldEditor from "@/components/projects/FieldEditor";
import {
  createField,
  validateFields,
  serializeFields,
} from "@/lib/project-fields";

const loadAppearance = () => import("@/components/projects/FormAppearance");
const loadVoice = () => import("@/components/projects/VoiceFormBuilder");
const FormAppearance = lazy(loadAppearance);
const VoiceFormBuilder = lazy(loadVoice);

function Extra({ label, checked, onChange, disabled, children }) {
  const helpId = useId();
  return <div className="space-y-1.5">
    <Checkbox label={label} checked={checked} onCheckedChange={onChange} disabled={disabled} aria-describedby={helpId} />
    <p id={helpId} className="text-pretty text-[13px] leading-5 text-muted-foreground">{children}</p>
  </div>;
}

export default function ProjectModal({
  isOpen,
  onClose,
  onSubmit,
  project,
}) {
  const { resolvedTheme } = useTheme();
  const [previewTheme, setPreviewTheme] = usePreviewTheme(isOpen);
  const formId = useId();
  const isOwner = !project?.role || project.role === "owner";
  const [step, setStep] = useState(1);
  const [name, setName] = useState(project?.name || "");
  const [shippingUpdatesEnabled, setShippingUpdatesEnabled] = useState(project ? project.shippingUpdatesEnabled === true : true);
  const [capture, setCapture] = useState({ pins: project ? project.capture?.pins === true : true, details: project?.capture?.details === true, screenshot: project?.capture?.screenshot === true });
  const [description, setDescription] = useState(project?.description || "");
  const [theme, setTheme] = useState(() =>
    project?.theme || (resolvedTheme === "dark" ? "dark" : "light"),
  );
  const [appearance, setAppearance] = useState(
    project?.appearance || { preset: "unified", colors: {} },
  );
  const [fields, setFields] = useState(() =>
    project?.fields?.length
      ? project.fields.map((field) => ({
          ...createField(field.type),
          ...field,
          id: field._id || crypto.randomUUID(),
          config: { min: 0, max: 100, step: 1, ...field.config },
          options: (field.options || []).map((option) => ({
            ...option,
            id: option._id || crypto.randomUUID(),
          })),
        }))
      : [createField("email")],
  );
  const draftKey = projectDraftKey({
    name,
    description,
    theme,
    appearance,
    shippingUpdatesEnabled,
    capture,
    fields,
  });
  const [initialDraftKey] = useState(() => draftKey);
  const edited = draftKey !== initialDraftKey;
  const hasChanges = !project || edited;
  const [discarding, setDiscarding] = useState(false);
  const [expanded, setExpanded] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  // Fetch the other tabs while the first one is being filled in.
  useEffect(() => {
    if (!isOpen) return;
    void loadAppearance().catch(() => {});
    void loadVoice().catch(() => {});
  }, [isOpen]);

  function requestClose() {
    if (pending) return;
    if (edited) setDiscarding(true);
    else onClose();
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (pending || !hasChanges) return;
    if (!name.trim()) {
      setError("Add a project name.");
      setStep(1);
      return;
    }
    const validation = validateFields(fields);
    if (validation) {
      setStep(2);
      setExpanded(fields.find((field) => validateFields([field]))?.id || null);
      setError(validation);
      return;
    }
    setPending(true);
    setError("");
    try {
      await onSubmit({
        name: name.trim(),
        description: description.trim(),
        theme,
        appearance,
        shippingUpdatesEnabled,
        capture,
        fields: serializeFields(fields),
      });
      onClose();
    } catch (error) {
      setError(error.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) requestClose();
      }}
    >
      <DialogContent
        className="flex h-[min(900px,calc(100dvh-2rem))] flex-col overflow-hidden bg-background p-0 text-foreground sm:max-w-[1040px]"
        size="xl"
        showCloseButton={!pending}
      >
        <Tabs
          value={String(step)}
          onValueChange={(value) => {
            if (!pending) {
              setStep(Number(value));
              setError("");
            }
          }}
          variant="underline"
          className="flex min-h-0 flex-1 flex-col"
        >
          <DialogHeader className="mb-0 shrink-0 gap-0 px-5 pt-5 sm:px-6">
            <DialogTitle>{project ? "Edit project" : "Create a project"}</DialogTitle>
            <DialogDescription className="sr-only">
              Set up your project, questions and appearance.
            </DialogDescription>
            <TabsList
              className="mt-2 w-full gap-5 border-b border-border"
              aria-label="Project editor"
            >
              {["Details", "Questions", "Appearance"].map((label, index) => (
                <TabsTrigger
                  key={label}
                  value={String(index + 1)}
                  disabled={pending}
                  className="rounded-sm px-0 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {label}
                  {index === 1 && <span className="ms-1.5 text-xs font-normal tabular-nums text-muted-foreground">{fields.length}</span>}
                </TabsTrigger>
              ))}
            </TabsList>
          </DialogHeader>
          <form
            id={formId}
            noValidate
            onSubmit={handleSubmit}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden"
          >
            <div className="min-w-0 lg:overflow-y-auto lg:overscroll-contain">
            <fieldset disabled={pending} className="min-w-0 p-5 sm:p-6">
              <TabsContent value="1" className="mt-0 space-y-5">
                <FormField
                  label="Project name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  required
                  maxLength={120}
                  autoFocus
                  placeholder="My product"
                />
                <FormField
                  as="textarea"
                  label="Description (optional)"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  rows={3}
                  maxLength={1000}
                  placeholder="What are you collecting feedback on?"
                />
              </TabsContent>
              <TabsContent value="2" className="mt-0 space-y-5">
                <Suspense fallback={<div className="shimmer-block h-[46px] rounded-xl" role="status" aria-label="Loading form builder" />}>
                  <VoiceFormBuilder
                    active={isOpen && !pending && step === 2}
                    onApply={(draft) => {
                      if (fields.length + draft.fields.length > 50) {
                        setError("A form can contain up to 50 questions.");
                        return;
                      }
                      const added = draft.fields.map((field) => ({
                        ...createField(field.type),
                        ...field,
                        options: (field.options || []).map((option) => ({
                          ...option,
                          id: crypto.randomUUID(),
                        })),
                      }));
                      setFields((previous) => [...previous, ...added]);
                      if (!name.trim()) setName(draft.name);
                      if (!description.trim()) setDescription(draft.description);
                      setExpanded(added[0]?.id || null);
                      setStep(2);
                    }}
                  />
                </Suspense>

                {fields.length > 0 && (
                  <div className="divide-y divide-border rounded-xl border border-border bg-card">
                    {fields.map((field, index) => (
                      <FieldEditor
                        key={field.id}
                        field={field}
                        index={index}
                        open={expanded === field.id}
                        onOpenChange={(open) => setExpanded(open ? field.id : null)}
                        onChange={(patch) =>
                          setFields((previous) =>
                            previous.map((item) =>
                              item.id === field.id ? { ...item, ...patch } : item,
                            ),
                          )
                        }
                        onRemove={() =>
                          setFields((previous) =>
                            previous.filter((item) => item.id !== field.id),
                          )
                        }
                      />
                    ))}
                  </div>
                )}
                <Button
                  type="button"
                  variant="secondary"
                  className="w-full"
                  disabled={fields.length >= 50}
                  onClick={() => {
                    const field = createField();
                    setFields((previous) => [...previous, field]);
                    setExpanded(field.id);
                  }}
                >
                  <span className="inline-flex items-center gap-2">
                    <HugeiconsIcon icon={Add01Icon} size={16} aria-hidden="true" />
                    Add question
                  </span>
                </Button>
                <fieldset className="space-y-4 border-t border-border pt-5">
                  <legend className="sr-only">Extras</legend>
                  <Extra label="Offer email updates when requests ship" checked={shippingUpdatesEnabled} onChange={setShippingUpdatesEnabled} disabled={!isOwner}>People can opt in when they respond, and get an email when a linked issue is done. Turning this off pauses those emails.</Extra>
                  <Extra label="Let people point at the page" checked={capture.pins} onChange={(pins) => setCapture((value) => ({ ...value, pins }))}>They pick the button or section they mean and write a comment on it. You get the component and where it is.</Extra>
                  <Extra label="Include page and browser details" checked={capture.details} onChange={(details) => setCapture((value) => ({ ...value, details }))}>Adds the page, browser, screen size and recent errors, so you don’t have to ask. People can check it or leave it out.</Extra>
                  <Extra label="Let people attach a screenshot" checked={capture.screenshot} onChange={(screenshot) => setCapture((value) => ({ ...value, screenshot }))}>Form fields are covered when they capture the tab. Uploaded pictures are theirs to cover. Pictures are deleted after 90 days.</Extra>
                </fieldset>
              </TabsContent>
              <TabsContent value="3" className="mt-0">
                {step === 3 && (
                  <Suspense fallback={<div className="shimmer-block h-64 rounded-xl" role="status" aria-label="Loading appearance controls" />}>
                    <FormAppearance
                      appearance={appearance}
                      onChange={setAppearance}
                      mode={previewTheme}
                    />
                  </Suspense>
                )}
              </TabsContent>
            </fieldset>
            </div>
            <div className="min-w-0 border-t border-border bg-muted/50 p-5 sm:p-6 lg:overflow-y-auto lg:overscroll-contain lg:border-s lg:border-t-0">
              <ProjectFormPreview
                name={name}
                shippingUpdatesEnabled={shippingUpdatesEnabled}
                fields={fields}
                theme={previewTheme}
                appearance={appearance}
                onThemeChange={(mode) => { setPreviewTheme(mode); setTheme(mode); }}
                disabled={pending}
              />
            </div>
          </form>
        </Tabs>
        <footer className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border px-5 py-3 sm:px-6">
          {error && <p role="alert" className="me-auto min-w-0 text-[13px] text-destructive">{error}</p>}
          <Button type="button" variant="ghost" disabled={pending} onClick={requestClose}>Cancel</Button>
          <Button
            type="submit"
            form={formId}
            disabled={!name.trim() || pending || !hasChanges}
            loading={pending}
          >
            {project ? "Save changes" : "Create project"}
          </Button>
        </footer>
        <ConfirmDialog
          open={discarding}
          onClose={() => setDiscarding(false)}
          onConfirm={() => { setDiscarding(false); onClose(); }}
          title="Discard your changes?"
          description="What you’ve changed in this project won’t be saved."
          confirmLabel="Discard"
        />
      </DialogContent>
    </Dialog>
  );
}
