"use client";

import { LucideProvider } from "lucide-react";

// Une seule taille et une seule épaisseur par défaut pour toutes les icônes.
export function IconDefaults({ children }: { children?: React.ReactNode }) {
  return (
    <LucideProvider size={16} strokeWidth={1.75}>
      {children}
    </LucideProvider>
  );
}
