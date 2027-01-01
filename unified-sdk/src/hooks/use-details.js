import { useCallback, useEffect, useRef, useState } from "react";
import { collectDetails, watchErrors } from "../lib/details.mjs";

// What is shown is the same object that is sent, so the two can never differ.
export function useDetails(enabled, appVersion) {
  const errors = useRef([]);
  const [details, setDetails] = useState(null);
  const [included, setIncluded] = useState(true);
  useEffect(() => {
    if (!enabled) return;
    const stop = watchErrors(next => {
      errors.current = next;
      setDetails(current => current && { ...current, errors: next });
    });
    return () => { stop(); errors.current = []; };
  }, [enabled]);
  const refresh = useCallback(() => {
    if (enabled) setDetails(collectDetails({ appVersion, errors: errors.current }));
  }, [enabled, appVersion]);
  return { details: enabled ? details : null, included, setIncluded, refresh };
}
