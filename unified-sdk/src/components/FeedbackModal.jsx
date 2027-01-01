import { Checkbox } from "../../../shared/controls/checkbox";
import { memo, useId, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowLeft01Icon, ArrowRight01Icon, BubbleChatIcon, Cancel01Icon } from "@hugeicons/core-free-icons";
import Stepper, { Step } from "./Stepper";
import Field from "./Field";
import DetailsField from "./DetailsField";
import PinsField from "./PinsField";
import ScreenshotField from "./ScreenshotField";

const FeedbackModal = memo(function FeedbackModal({ isOpen, onClose, formData, theme, answers, onSubmit, onChange, pending = false, error, subscribed = false, onSubscribedChange, subscriptionEmail = "", onSubscriptionChange, details, pins, screenshot }) {
  const [fieldError, setFieldError] = useState("");
  const [currentStep, setCurrentStep] = useState(0);
  const instanceId = useId();
  const form = useRef(null);
  if (!isOpen) return null;
  const total = formData.fields.length;
  const current = formData.fields[currentStep];
  const hasEmailAnswer = formData.fields.some(field => field.type === "email" && typeof answers[field._id] === "string" && answers[field._id].trim());
  function submit(event) {
    event.preventDefault();
    if (pending || pins?.busy || screenshot?.busy) return;
    if (current.type === "date" && current.required && !answers[current._id]) {
      setFieldError("Choose a date to continue.");
      form.current.getRootNode().getElementById(`${instanceId}-field-${current._id}`)?.focus();
      return;
    }
    if (current.type === "mcq" && current.required && !current.options?.some(option => option.value === answers[current._id])) {
      setFieldError("Choose an option to continue.");
      form.current.querySelector('[role="radio"]')?.focus();
      return;
    }
    // Say it in the form's own words and style instead of the browser's bubble.
    const invalid = [...form.current.querySelectorAll("input, textarea")].find(input => !input.validity.valid);
    if (invalid) {
      setFieldError(invalid.validity.valueMissing ? "Add an answer to continue." : invalid.type === "email" ? "Enter a full email address." : "Check this answer.");
      invalid.focus();
      return;
    }
    setFieldError("");
    if (currentStep === total - 1) onSubmit(event);
    else setCurrentStep(value => value + 1);
  }
  return <div className="uf-form-content">
    <div className="uf-heading-row">
      <div className="uf-eyebrow"><HugeiconsIcon icon={BubbleChatIcon} size={17} aria-hidden="true" /><span>Feedback</span></div>
      <button type="button" className="uf-icon-button" onClick={onClose} disabled={pending || pins?.busy || screenshot?.busy} aria-label="Close feedback"><HugeiconsIcon icon={Cancel01Icon} size={18} aria-hidden="true" /></button>
    </div>
    <header className="uf-heading"><h2>{formData.name}</h2><p>Share an idea or report a problem.</p></header>
    <form ref={form} noValidate onSubmit={submit}>
      <div className="uf-question-meta"><span>Question {currentStep + 1} of {total}</span><span>{current.required ? "Required" : "Optional"}</span></div>
      <Stepper step={currentStep + 1} indicator="bars" disableStepIndicators showFooter={false} frame={false} theme={theme} width="100%" radius={10}
        style={{ "--stepper-ink": "var(--uf-text)", "--stepper-muted": "var(--uf-muted)", "--stepper-solid": "var(--uf-accent)", "--stepper-solid-ink": "var(--uf-accentText)", "--stepper-track": "var(--uf-border)" }}>
        {formData.fields.map(field => <Step key={field._id}>
          <div className="uf-question">
            <label id={`${instanceId}-label-${field._id}`} htmlFor={`${instanceId}-field-${field._id}`} className="uf-question-label">{field.label}</label>
            <fieldset disabled={pending} className="uf-fieldset">
              <Field field={field} value={answers[field._id]} idPrefix={instanceId} onChange={(id, value) => { setFieldError(""); onChange(id, value); }} />
            </fieldset>
          </div>
        </Step>)}
      </Stepper>
      {currentStep === total - 1 && formData.shippingUpdatesEnabled && onSubscribedChange && <div className="uf-question uf-extra">
        <Checkbox formTheme checked={subscribed} onCheckedChange={onSubscribedChange} disabled={pending} label="Email me when my request ships" />
        {subscribed && !hasEmailAnswer && <div>
          <label className="uf-question-label" htmlFor={`${instanceId}-subscription`}>Email for updates</label>
          <input className="uf-input" id={`${instanceId}-subscription`} type="email" autoComplete="email" required maxLength={254} value={subscriptionEmail} onChange={event => { setFieldError(""); onSubscriptionChange(event.target.value); }} disabled={pending} />
        </div>}
      </div>}
      {currentStep === total - 1 && screenshot?.enabled && <ScreenshotField screenshot={screenshot} disabled={pending} />}
      {currentStep === total - 1 && pins?.enabled && <PinsField pins={pins} disabled={pending || screenshot?.busy} />}
      {currentStep === total - 1 && details?.details && <DetailsField details={details.details} included={details.included} onIncludedChange={details.setIncluded} disabled={pending} />}
      {(error || fieldError) && <p role="alert" className="uf-error">{fieldError || error}</p>}
      <footer className="uf-form-footer">
        <button type="button" className="uf-button uf-button-back" disabled={pending || pins?.busy || screenshot?.busy} style={{ visibility: currentStep === 0 ? "hidden" : undefined }} onClick={() => { setFieldError(""); setCurrentStep(value => Math.max(0, value - 1)); }}><HugeiconsIcon icon={ArrowLeft01Icon} size={16} aria-hidden="true" />Back</button>
        <button type="submit" disabled={pending || pins?.busy || screenshot?.busy} className="uf-button uf-button-primary">
          {pending ? <><span className="uf-spinner" aria-hidden="true" />Sending…</> : <>{currentStep === total - 1 ? "Send feedback" : "Continue"}<HugeiconsIcon icon={ArrowRight01Icon} size={16} aria-hidden="true" /></>}
        </button>
      </footer>
    </form>
  </div>;
});
export default FeedbackModal;
