"use client";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

// Infobulle en une ligne : <Tip label="Copier"><button /></Tip>. Sans libellé, l'enfant seul.
export function Tip({ label, side = "top", align = "center", disabled, children }: { label?: React.ReactNode; side?: "top" | "right" | "bottom" | "left"; align?: "start" | "center" | "end"; disabled?: boolean; children: React.ReactNode }) {
  if (disabled || !label) return <>{children}</>;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side={side} align={align}>{label}</TooltipContent>
    </Tooltip>
  );
}
