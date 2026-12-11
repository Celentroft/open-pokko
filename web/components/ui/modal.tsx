"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

// Dialogue natif. `dirty` : le formulaire a été modifié, on ne ferme plus au clic sur le fond
// et on demande confirmation (via `onDirtyClose`) avant de perdre la saisie.
export function Modal({ label, onClose, className, children, dirty, onDirtyClose, dismissable = true }: { label?: any; onClose?: (...args: any[]) => any; className?: string; children?: React.ReactNode; dirty?: any; onDirtyClose?: (...args: any[]) => any; dismissable?: any }) {
  const ref = useRef(null);
  const downOnBackdrop = useRef(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog.open) dialog.showModal();
    // Le focus va à l'élément marqué, plutôt qu'au premier bouton (qui afficherait son infobulle).
    dialog.querySelector("[data-autofocus]")?.focus({ preventScroll: true });
  }, []);

  function requestClose() {
    if (dirty && onDirtyClose) return onDirtyClose();
    if (!dirty) onClose();
  }

  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault();
        requestClose();
      }}
      // Ferme seulement si l'appui ET le relâchement visent le fond : une sélection de texte qui déborde ne ferme rien.
      onPointerDown={(e) => (downOnBackdrop.current = e.target === ref.current)}
      onClick={(e) => {
        if (dismissable && downOnBackdrop.current && e.target === ref.current) requestClose();
        downOnBackdrop.current = false;
      }}
      className={cn(
        "modal m-auto max-h-[92dvh] w-[92vw] overflow-hidden rounded-panel border-[3px] border-border bg-background p-0 text-foreground shadow-raised",
        "max-sm:h-dvh max-sm:max-h-none max-sm:w-screen max-sm:max-w-none max-sm:rounded-none max-sm:border-0",
        className,
      )}
    >
      {children}
    </dialog>
  );
}

export function ModalHeader({ title, onClose, children, className }: { title?: any; onClose?: (...args: any[]) => any; children?: React.ReactNode; className?: string }) {
  return (
    <header className={cn("flex items-center gap-3 px-6 pb-2 pt-5 max-sm:px-4", className)}>
      <h2 className="min-w-0 flex-1 truncate text-heading font-bold">{title}</h2>
      {children}
      {onClose && (
        <button type="button" onClick={onClose} aria-label={t("Fermer")} className="btn btn-ghost btn-icon -mr-2">
          <X size={18} />
        </button>
      )}
    </header>
  );
}
