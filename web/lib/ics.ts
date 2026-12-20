// Un rendez-vous en fichier .ics, que tous les agendas savent ouvrir.
const stamp = (time: number) => new Date(time).toISOString().replace(/[-:]|\.\d{3}/g, "");
const escaped = (text: string) => text.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");

export function icsFile({ id, title, start, minutes }: { id: string; title: string; start: number; minutes: number }) {
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Open-Pokko//FR", "BEGIN:VEVENT", `UID:${id}@open-pokko`, `DTSTAMP:${stamp(Date.now())}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(start + minutes * 60_000)}`, `SUMMARY:${escaped(title)}`, "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
}
