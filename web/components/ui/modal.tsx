"use client";

import { useRef } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

// Dialogue shadcn, monté seulement quand il est ouvert. `dirty` : le formulaire a été modifié, on demande
// confirmation (via `onDirtyClose`) avant de perdre la saisie. `dismissable` : un clic sur le fond ferme.
export function Modal({ label, onClose, className, children, dirty, onDirtyClose, dismissable = true }: { label: string; onClose: () => void; className?: string; children?: React.ReactNode; dirty?: boolean; onDirtyClose?: () => void; dismissable?: boolean }) {
  const content = useRef<HTMLDivElement>(null);

  function requestClose() {
    if (dirty && onDirtyClose) return onDirtyClose();
    if (!dirty) onClose();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && requestClose()}>
      <DialogContent
        ref={content}
        aria-describedby={undefined}
        // Le focus va à l'élément marqué, plutôt qu'au premier bouton (qui afficherait son infobulle).
        onOpenAutoFocus={(e) => {
          const target = content.current?.querySelector<HTMLElement>("[data-autofocus]");
          if (!target) return;
          e.preventDefault();
          target.focus({ preventScroll: true });
        }}
        onPointerDownOutside={(e) => {
          // Fermer une notification ne ferme pas le dialogue qu'elle recouvre.
          if (!dismissable || (e.target as HTMLElement).closest?.("[data-toasts]")) e.preventDefault();
        }}
        className={className}
      >
        <DialogTitle className="sr-only">{label}</DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  );
}

export function ModalHeader({ title, onClose, children, className }: { title?: React.ReactNode; onClose?: () => void; children?: React.ReactNode; className?: string }) {
  return (
    <header className={cn("flex items-center gap-3 px-6 pb-2 pt-5 max-sm:px-4", className)}>
      <h2 className="min-w-0 flex-1 truncate text-heading font-semibold">{title}</h2>
      {children}
      {onClose && (
        <Button variant="ghost" icon onClick={onClose} aria-label={t("Fermer")} className="-mr-2">
          <X size={18} />
        </Button>
      )}
    </header>
  );
}
