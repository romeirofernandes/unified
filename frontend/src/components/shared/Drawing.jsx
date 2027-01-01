import { Component, Suspense, lazy, useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";
import { Resting } from "@/components/anatomy/resting";

const figures = {
  phone: lazy(() => import("@/components/anatomy/phone/phone").then((m) => ({ default: m.Phone }))),
  sorter: lazy(() => import("@/components/anatomy/mail-sorter/mail-sorter").then((m) => ({ default: m.MailSorter }))),
  conveyor: lazy(() => import("@/components/anatomy/conveyor/conveyor").then((m) => ({ default: m.Conveyor }))),
  mailbox: lazy(() => import("@/components/anatomy/mailbox/mailbox").then((m) => ({ default: m.Mailbox }))),
  switchboard: lazy(() => import("@/components/anatomy/switchboard/switchboard").then((m) => ({ default: m.Switchboard }))),
  computer: lazy(() => import("@/components/anatomy/chat-machine/chat-machine").then((m) => ({ default: m.ChatMachine }))),
};

// A drawing that fails to download leaves its space empty instead of taking the page down.
class Optional extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

const ONCE_SECONDS = 9;

// Loads a drawing shortly before it scrolls into view, in a box that already has its size.
// It plays for a few seconds each time it comes into view, then rests. `loop` leaves that to the caller.
export default function Drawing({ figure, className = "", loop = false, ...props }) {
  const { resolvedTheme } = useTheme();
  const box = useRef(null);
  const [near, setNear] = useState(false);
  const [rested, setRested] = useState(false);
  const Figure = figures[figure];

  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      // A busy page can deliver several changes at once, so check them all.
      if (!entries.some((entry) => entry.isIntersecting)) return;
      setNear(true);
      observer.disconnect();
    }, { rootMargin: "500px" });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (loop) return;
    let timer;
    const observer = new IntersectionObserver((entries) => {
      clearTimeout(timer);
      setRested(false);
      if (entries.at(-1).isIntersecting) timer = setTimeout(() => setRested(true), ONCE_SECONDS * 1000);
    }, { threshold: 0.4 });
    observer.observe(box.current);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [loop]);

  const drawing = <Figure outline theme={resolvedTheme === "dark" ? "dark" : "light"} {...props} />;
  return (
    <div ref={box} className={`aspect-[4/3] ${className}`}>
      {near && (
        <Optional>
        <Suspense fallback={null}>
          <div className="animate-in fade-in duration-300 motion-reduce:animate-none">
            {loop ? drawing : <Resting value={rested}>{drawing}</Resting>}
          </div>
        </Suspense>
        </Optional>
      )}
    </div>
  );
}
