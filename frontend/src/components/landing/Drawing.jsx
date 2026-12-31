import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";

const figures = {
  phone: lazy(() => import("@/components/anatomy/phone/phone").then((m) => ({ default: m.Phone }))),
  sorter: lazy(() => import("@/components/anatomy/mail-sorter/mail-sorter").then((m) => ({ default: m.MailSorter }))),
  conveyor: lazy(() => import("@/components/anatomy/conveyor/conveyor").then((m) => ({ default: m.Conveyor }))),
  mailbox: lazy(() => import("@/components/anatomy/mailbox/mailbox").then((m) => ({ default: m.Mailbox }))),
  switchboard: lazy(() => import("@/components/anatomy/switchboard/switchboard").then((m) => ({ default: m.Switchboard }))),
  computer: lazy(() => import("@/components/anatomy/chat-machine/chat-machine").then((m) => ({ default: m.ChatMachine }))),
};

// Loads a drawing shortly before it scrolls into view, in a box that already has its size.
export default function Drawing({ figure, className = "", ...props }) {
  const { resolvedTheme } = useTheme();
  const box = useRef(null);
  const [near, setNear] = useState(false);
  const Figure = figures[figure];

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setNear(true);
      observer.disconnect();
    }, { rootMargin: "500px" });
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={box} className={`aspect-[4/3] ${className}`}>
      {near && (
        <Suspense fallback={null}>
          <div className="animate-in fade-in duration-300 motion-reduce:animate-none">
            <Figure outline theme={resolvedTheme === "dark" ? "dark" : "light"} {...props} />
          </div>
        </Suspense>
      )}
    </div>
  );
}
