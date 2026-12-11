"use client";

import { ThemePicker } from "@/components/settings/theme-picker";

export function AppearancePanel({ data, onTheme }: { data?: any; onTheme?: (...args: any[]) => any }) {
  return <ThemePicker theme={data.user.theme} onChange={onTheme} />;
}
