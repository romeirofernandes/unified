import { useCallback, useEffect, useRef, useState } from "react";
import { collectDetails, watchErrors } from "../lib/details.mjs";

// Read once when the form opens. What is shown is the same object that is sent, and later errors never slip in.
export function useDetails(enabled, appVersion) {
  const errors = useRef([]);
  const [details, setDetails] = useState(null);
  const [included, setIncluded] = useState(true);
  useEffect(() => {
    if (!enabled) return;
    const stop = watchErrors(next => { errors.current = next; });
    return () => { stop(); errors.current = []; };
  }, [enabled]);
  const refresh = useCallback(() => {
    if (enabled) setDetails(collectDetails({ appVersion, errors: errors.current }));
  }, [enabled, appVersion]);
  return { details: enabled ? details : null, included, setIncluded, refresh };
}
