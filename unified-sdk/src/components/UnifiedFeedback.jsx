import FormFont from "../../../shared/FormFont";
import { formThemeStyle } from "../../../shared/form-theme.mjs";
import { useState, useEffect, useCallback, useRef, memo } from "react";
import { useHostTheme } from "../hooks/use-host-theme";
import { useDetails } from "../hooks/use-details";
import { usePins } from "../hooks/use-pins";
import { useScreenshot } from "../hooks/use-screenshot";
import { reportLink } from "../lib/report-link.mjs";
import FeedbackShell from "./FeedbackShell";
import FeedbackModal from "./FeedbackModal";

// Changing identity remounts the session, including answers, timers and requests.
const UnifiedFeedback = memo(function UnifiedFeedback(props) {
  return <FeedbackSession key={JSON.stringify([props.projectId, props.apiUrl])} {...props} />;
});

function FeedbackSession({ projectId, theme, apiUrl = import.meta.env.VITE_API_URL || "http://localhost:8000", position, triggerStyle, appVersion, privateSelector }) {
  const [resource, setResource] = useState({ status: "loading", data: null });
  const [status, setStatus] = useState("closed");
  const [answers, setAnswers] = useState({});
  const [subscribed, setSubscribed] = useState(false);
  const [subscriptionEmail, setSubscriptionEmail] = useState("");
  const [error, setError] = useState("");
  const [reportUrl, setReportUrl] = useState(null);
  const request = useRef(null);
  const baseUrl = apiUrl.replace(/\/$/, "");
  const pending = status === "sending";
  const success = status === "success" || status === "success-closing";
  const formData = resource.data;
  const { mode: widgetTheme, anchorRef } = useHostTheme(theme, formData?.theme);
  const details = useDetails(formData?.capture?.details === true, appVersion);
  const pins = usePins(formData?.capture?.pins === true, privateSelector);
  const screenshot = useScreenshot(formData?.capture?.screenshot === true, privateSelector);
  const { refresh: refreshDetails } = details;

  useEffect(() => {
    if (!projectId) return;
    const controller = new AbortController();
    fetch(`${baseUrl}/api/widget/${projectId}`, {
      signal: controller.signal,
    }).then(async (response) => {
      if (!response.ok) throw new Error("Could not load feedback form.");
      const data = await response.json();
      if (!Array.isArray(data.fields) || !data.fields.length) throw new Error("The feedback form has no questions.");
      if (!controller.signal.aborted) setResource({ status: "ready", data });
    }).catch((error) => {
      if (!controller.signal.aborted) setResource({ status: "error", data: null, error: error.message });
    });
    return () => controller.abort();
  }, [projectId, baseUrl]);

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    // The report link is only shown here, so leave it up until the person is done with it.
    if (status !== "success" || reportUrl) return;
    const timer = setTimeout(() => setStatus("success-closing"), 1800);
    return () => clearTimeout(timer);
  }, [status, reportUrl]);

  const handleClose = useCallback(() => {
    if (request.current) return;
    setStatus((current) => current === "success" || current === "success-closing" ? "success-closing" : "closed");
  }, []);
  const handleInputChange = useCallback((id, value) => {
    setAnswers((previous) => ({ ...previous, [id]: value }));
  }, []);
  const handleSubmit = async (event) => {
    event.preventDefault();
    // A ref guards same-tick double submits before React commits the sending state.
    if (request.current || pins.busy || screenshot.busy || status === "success") return;
    const controller = new AbortController();
    request.current = controller;
    setStatus("sending");
    setError("");
    const formAnswers = { ...answers };
    for (const field of formData.fields) {
      if (field.type === "slider" && formAnswers[field._id] === undefined) formAnswers[field._id] = field.config?.min ?? 0;
    }
    const existingEmail = formData.fields.filter(field => field.type === "email").map(field => answers[field._id]).find(value => typeof value === "string" && value.trim());
    const updateEmail = subscribed && formData.shippingUpdatesEnabled ? (existingEmail || subscriptionEmail) : undefined;
    try {
      const response = await fetch(`${baseUrl}/api/widget/${projectId}`, {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          formAnswers, subscriptionEmail: updateEmail,
          context: details.included && details.details || undefined,
          pins: pins.enabled && pins.entries.length ? pins.values : undefined,
          screenshot: screenshot.result?.dataUrl,
        }),
      });
      if (response.status === 413 && screenshot.result) throw new Error("The screenshot is too large to send. Remove it and try again.");
      if (!response.ok) throw new Error("Could not send feedback. Please try again.");
      const saved = await response.json().catch(() => null);
      if (!controller.signal.aborted) {
        setReportUrl(reportLink(saved?.reportUrl));
        setStatus("success");
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setStatus("error");
        setError(error.message || "Could not send feedback. Please try again.");
      }
    } finally {
      if (request.current === controller) request.current = null;
    }
  };

  return (
    <>
    <span ref={anchorRef} hidden aria-hidden="true" />
    {resource.status === "ready" && status !== "dismissed" && <FeedbackShell open={status !== "closed" && status !== "success-closing"} onCloseComplete={status === "success-closing" ? () => setStatus("dismissed") : undefined} onOpen={() => { refreshDetails(); setStatus("editing"); }} onClose={handleClose}
      storageKey={`unified-feedback:dismissed:${baseUrl}:${projectId}`} launcher={{ ...formData.appearance?.launcher, ...(triggerStyle ? { style: triggerStyle } : {}) }} pending={pending} pins={pins} locked={screenshot.busy || pins.busy} reportUrl={reportUrl} success={success} position={position || formData.appearance?.launcher?.position} theme={widgetTheme} style={formThemeStyle(formData.appearance, widgetTheme)}>
      <FormFont appearance={formData.appearance} />
      <FeedbackModal isOpen onClose={handleClose} formData={formData} theme={widgetTheme} details={details} pins={pins} screenshot={screenshot}
        subscribed={subscribed} onSubscribedChange={setSubscribed} subscriptionEmail={subscriptionEmail} onSubscriptionChange={setSubscriptionEmail} answers={answers} onSubmit={handleSubmit} pending={pending} error={error} onChange={handleInputChange} />
    </FeedbackShell>}
    </>
  );
}

export default UnifiedFeedback;
