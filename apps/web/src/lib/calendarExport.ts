/**
 * Mosaic RFC 5545 iCalendar (.ics) and Web Calendar Sync Generator
 * Enables 1-click export of space schedules and itinerary stops to
 * Apple Calendar, Google Calendar, Outlook, and Android.
 */

export interface CalendarEventItem {
  id: string;
  title: string;
  description?: string;
  location?: string;
  startTime: string; // ISO string
  endTime?: string;   // ISO string
}

function formatIcsDate(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function escapeIcsText(str?: string): string {
  if (!str) return "";
  return str
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}

export function generateIcsContent(
  spaceTitle: string,
  events: CalendarEventItem[]
): string {
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Mosaic//Mosaic Space Calendar//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(spaceTitle)}`,
  ];

  events.forEach((evt) => {
    const start = formatIcsDate(evt.startTime);
    // If no endTime provided, default to 1 hour after start
    const end = evt.endTime
      ? formatIcsDate(evt.endTime)
      : formatIcsDate(new Date(new Date(evt.startTime).getTime() + 60 * 60 * 1000).toISOString());

    lines.push("BEGIN:VEVENT");
    lines.push(`UID:mosaic-${evt.id}@mosaic.local`);
    lines.push(`DTSTAMP:${formatIcsDate(new Date().toISOString())}`);
    lines.push(`DTSTART:${start}`);
    lines.push(`DTEND:${end}`);
    lines.push(`SUMMARY:${escapeIcsText(evt.title)}`);
    if (evt.description) {
      lines.push(`DESCRIPTION:${escapeIcsText(evt.description)}`);
    }
    if (evt.location) {
      lines.push(`LOCATION:${escapeIcsText(evt.location)}`);
    }
    lines.push("STATUS:CONFIRMED");
    lines.push("END:VEVENT");
  });

  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

export function downloadIcsFile(spaceTitle: string, events: CalendarEventItem[]): void {
  const icsString = generateIcsContent(spaceTitle, events);
  const blob = new Blob([icsString], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const safeName = spaceTitle.toLowerCase().replace(/[^a-z0-9]/g, "-") || "event";

  const link = document.createElement("a");
  link.href = url;
  link.setAttribute("download", `mosaic-${safeName}-itinerary.ics`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function getGoogleCalendarUrl(event: CalendarEventItem): string {
  const start = formatIcsDate(event.startTime);
  const end = event.endTime
    ? formatIcsDate(event.endTime)
    : formatIcsDate(new Date(new Date(event.startTime).getTime() + 60 * 60 * 1000).toISOString());

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: event.title,
    dates: `${start}/${end}`,
    details: event.description || "",
    location: event.location || "",
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
