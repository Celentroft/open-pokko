import { Bot, CalendarCheck, Coffee, Crown, GraduationCap, PenLine, Search, Swords } from "lucide-react";

// Icône de chaque « âme » (type d'agent) de lib/agents.js.
export const TYPE_ICONS = {
  assistant: Bot,
  researcher: Search,
  writer: PenLine,
  organizer: CalendarCheck,
  leader: Crown,
  skeptic: Swords,
  mentor: GraduationCap,
  companion: Coffee,
};

export function SoulIcon({ type, ...props }: { type?: any; [key: string]: any }) {
  const Icon = TYPE_ICONS[type] ?? Bot;
  return <Icon aria-hidden {...props} />;
}
