import { useId, useState } from "react";
import { AnimatePresence, motion as Motion, useReducedMotion } from "motion/react";
import { Checkbox } from "../../../shared/controls/checkbox";
import { contentEase } from "./feedback-motion.mjs";

const labels = { page: "Page", browser: "Browser", system: "System", viewport: "Window", language: "Language", appVersion: "App version" };

export default function DetailsField({ details, included, onIncludedChange, disabled }) {
  const [shown, setShown] = useState(false);
  const reduced = useReducedMotion();
  const listId = useId();
  return <div className="uf-extra">
    <div className="uf-details-row">
      <Checkbox formTheme checked={included} onCheckedChange={onIncludedChange} disabled={disabled} label="Includes page, browser and error details" />
      <button type="button" className="uf-text-button" aria-expanded={shown} aria-controls={listId} aria-label={shown ? "Hide the details" : "View the details"} onClick={() => setShown(value => !value)}>{shown ? "Hide" : "View"}</button>
    </div>
    <div id={listId}>
      <AnimatePresence initial={false}>{shown && <Motion.div className="uf-details-clip"
        initial={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }} animate={reduced ? { opacity: 1 } : { opacity: 1, height: "auto" }} exit={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
        transition={{ duration: reduced ? 0.12 : 0.22, ease: contentEase }}>
        {included ? <dl className="uf-details" tabIndex={0} aria-label="Details that will be sent">
          {Object.entries(labels).filter(([key]) => details[key]).map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{details[key]}</dd></div>)}
          <div><dt>Recent errors</dt><dd>{details.errors?.length ? <ul>{details.errors.map(error => <li key={error.message}>{error.message}<time dateTime={error.at}>{new Date(error.at).toLocaleTimeString()}</time></li>)}</ul> : "None"}</dd></div>
        </dl> : <p className="uf-details">These details are left out. Only your answers are sent.</p>}
      </Motion.div>}</AnimatePresence>
    </div>
  </div>;
}
