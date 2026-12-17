import * as Calendar from 'expo-calendar';
import type { ExpoCalendar, ExpoCalendarEvent } from 'expo-calendar';
import type { ParsedEvent } from './parse';

export async function hasCalendarPermission(): Promise<boolean> {
  const res = await Calendar.getCalendarPermissions();
  return res.granted;
}

export async function requestCalendarPermission(): Promise<boolean> {
  const res = await Calendar.requestCalendarPermissions();
  return res.granted;
}

/** Calendars the user can write to, primary ones first. */
export async function writableCalendars(): Promise<ExpoCalendar[]> {
  const all = await Calendar.getCalendars();
  return all
    .filter((c) => c.allowsModifications && c.isVisible !== false)
    .sort((a, b) => Number(Boolean(b.isPrimary)) - Number(Boolean(a.isPrimary)));
}

/** Titles of events that overlap the given range in any of the calendars. */
export async function conflictsFor(calendars: ExpoCalendar[], start: Date, end: Date): Promise<string[]> {
  if (calendars.length === 0) return [];
  const events = await Calendar.listEvents(calendars, start, end);
  return events.filter((e) => !e.allDay).map((e) => e.title).filter(Boolean);
}

export async function saveEvent(
  calendar: ExpoCalendar,
  ev: ParsedEvent,
  title: string,
  location: string | null,
  sourceText: string,
): Promise<ExpoCalendarEvent> {
  if (!ev.start || !ev.end) throw new Error('Etkinliğin tarihi yok');
  return calendar.createEvent({
    title: title.trim() || 'Etkinlik',
    startDate: ev.start,
    endDate: ev.end,
    allDay: ev.allDay,
    location: location?.trim() || undefined,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    // alarmsMinutes holds "minutes before"; the calendar wants a signed offset.
    alarms: ev.alarmsMinutes.map((m) => ({ relativeOffset: -m })),
    notes: `Tarihle ile eklendi.\n\n"${sourceText.slice(0, 500)}"`,
  });
}
