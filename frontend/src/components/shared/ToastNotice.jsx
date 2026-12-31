import { useEffect, useRef } from "react";
import { Toast } from "@animate-ui/react/primitives/base-ui/toast";

function ToastContent({ message, noticeId = "", action, onClose }) {
  const { toasts, add, close } = Toast.useToastManager();
  const current = useRef(null);
  const previous = useRef("");
  useEffect(() => {
    // An id lets the same message show again for a new event.
    const notice = message && `${noticeId}:${message}`;
    if (notice === previous.current) return;
    previous.current = notice;
    const old = current.current;
    current.current = null;
    if (old) close(old);
    if (!message) return;
    const id = add({ title: message, data: { action }, timeout: action ? 8000 : 6000, onClose: () => {
      if (current.current !== id) return;
      current.current = null;
      onClose();
    } });
    current.current = id;
  }, [message, noticeId, action, onClose, add, close]);
  return <Toast.Portal>
    <Toast.Viewport className="fixed bottom-5 end-5 z-[100] w-96 max-w-[calc(100vw-2.5rem)] outline-none">
      {toasts.map((toast) => <Toast.Root key={toast.id} toast={toast} className="absolute bottom-0 end-0 w-full overflow-hidden rounded-md border border-border bg-card px-4 py-3 text-foreground shadow-lg">
        <Toast.Content className="flex items-center gap-4">
          <Toast.Title render={<p />} className="min-w-0 flex-1 font-sans text-sm font-normal leading-6" />
          {toast.data?.action && <button type="button" onClick={() => { close(toast.id); toast.data.action.onClick(); }} className="shrink-0 rounded px-2 py-1 text-xs font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">{toast.data.action.label}</button>}
          <Toast.Close className="shrink-0 rounded px-2 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring" aria-label="Dismiss notification">Dismiss</Toast.Close>
        </Toast.Content>
      </Toast.Root>)}
    </Toast.Viewport>
  </Toast.Portal>;
}

export default function ToastNotice(props) {
  return <Toast.Provider><ToastContent {...props} /></Toast.Provider>;
}
