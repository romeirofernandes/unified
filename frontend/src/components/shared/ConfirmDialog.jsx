import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useRef } from "react";
import { ErrorMessage } from "./PageState";

export default function ConfirmDialog({
  open,
  onClose,
  title,
  description,
  onConfirm,
  pending,
  error,
  children,
  confirmLabel = "Delete",
  confirmVariant = "destructive",
}) {
  // Callers clear their selection to close. Keep the words until the dialog has gone.
  const copy = useRef({ title, description, confirmLabel, confirmVariant });
  if (open) copy.current = { title, description, confirmLabel, confirmVariant };
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !pending) onClose();
      }}
    >
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain text-foreground"
        showCloseButton={!pending}
      >
        <DialogHeader>
          <DialogTitle>{copy.current.title}</DialogTitle>
          <DialogDescription>{copy.current.description}</DialogDescription>
        </DialogHeader>
        {children}
        <ErrorMessage>{error}</ErrorMessage>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button
            onClick={onConfirm}
            loading={pending}
            variant={copy.current.confirmVariant}
          >
            {copy.current.confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
