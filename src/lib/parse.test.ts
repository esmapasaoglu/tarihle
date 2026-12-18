import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseEvent, withDate, withTime } from './parse.ts';

// Thursday 17 December 2026, 10:00 local time.
const NOW = new Date(2026, 11, 17, 10, 0);

function ymdhm(d: Date | null): string {
  if (!d) return 'null';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

const cases: { text: string; start: string; title?: string; location?: string | null; allDay?: boolean; dateConf?: 'high' | 'low'; timeConf?: 'high' | 'low' }[] = [
  { text: 'Cumartesi 14:00\'te Moda\'da kahvaltı, gelir misiniz?', start: '2026-12-19 14:00', title: 'Kahvaltı', location: 'Moda' },
  { text: 'Bu perşembe 20:00, Kadıköy Spor Tesisi. Unutmayın!', start: '2026-12-17 20:00', location: 'Kadıköy Spor Tesisi' },
  { text: 'Yarın akşam 8\'de bizde yemek', start: '2026-12-18 20:00', title: 'Yemek' },
  { text: 'Haftaya salı saat 15.30\'da dişçi randevum var', start: '2026-12-22 15:30', title: 'Diş hekimi' },
  { text: 'Veli toplantısı 8 Ocak 18:00, karne getirin', start: '2027-01-08 18:00', title: 'Veli toplantısı' },
  { text: 'Toplantı 15.01.2027 saat 09:30', start: '2027-01-15 09:30', title: 'Toplantı' },
  { text: 'Ayın 28\'i Ece\'nin doğum günü', start: '2026-12-28 00:00', title: 'Doğum günü', allDay: true },
  { text: 'Pazartesi sabah 9 buçukta mülakat', start: '2026-12-21 09:30', title: 'Görüşme' },
  { text: 'Cumaya sinemaya gidelim, 21:15 seansı', start: '2026-12-18 21:15', title: 'Sinema' },
  { text: 'Yarından sonra öğleden sonra 3 gibi kahve?', start: '2026-12-19 15:00', title: 'Kahve' },
  { text: 'Bu akşam halı saha var mı', start: '2026-12-17 19:00', title: 'Halı saha', timeConf: 'low' },
  { text: 'Konser 3 gün sonra 20:30', start: '2026-12-20 20:30', title: 'Konser' },
  { text: 'Bu hafta sonu bir kahvaltı yapalım mı?', start: '2026-12-19 00:00', title: 'Kahvaltı', allDay: true, dateConf: 'low' },
  { text: 'Saat 3\'te buluşalım', start: '2026-12-17 15:00', timeConf: 'low', dateConf: 'low' },
  { text: '9:00 - 11:00 sınav, A blok', start: '2026-12-18 09:00', title: 'Sınav' },
  { text: 'Uçuşum 2 Şubat 06:45 Sabiha Gökçen', start: '2027-02-02 06:45', title: 'Uçuş' },
  { text: 'gelecek hafta çarşamba 19:00 Ataşehir Arena\'da maç', start: '2026-12-23 19:00', title: 'Maç', location: 'Ataşehir Arena' },
  { text: 'Perşembe 9\'da', start: '2026-12-24 09:00', dateConf: 'low' },
];

for (const c of cases) {
  test(c.text, () => {
    const ev = parseEvent(c.text, NOW);
    assert.equal(ev.found, true, 'should find a date or time');
    assert.equal(ymdhm(ev.start), c.start);
    if (c.title) assert.equal(ev.title, c.title);
    if (c.location !== undefined) assert.equal(ev.location, c.location);
    if (c.allDay !== undefined) assert.equal(ev.allDay, c.allDay);
    if (c.dateConf) assert.equal(ev.confidence.date, c.dateConf);
    if (c.timeConf) assert.equal(ev.confidence.time, c.timeConf);
  });
}

test('time range sets the end', () => {
  const ev = parseEvent('14:00 - 16:00 sınav', NOW);
  assert.equal(ymdhm(ev.end), '2026-12-17 16:00');
});

test('nothing found in plain text', () => {
  const ev = parseEvent('Nasılsınız arkadaşlar?', NOW);
  assert.equal(ev.found, false);
  assert.equal(ev.start, null);
});

test('hafta sonu offers Saturday and Sunday', () => {
  const ev = parseEvent('hafta sonu kahvaltı', NOW);
  assert.deepEqual(ev.dateAlternatives.map((a) => a.label), ['Cumartesi 19 Ara', 'Pazar 20 Ara']);
});

test('ambiguous hour offers both halves of the day', () => {
  const ev = parseEvent('saat 9 gibi gel', NOW);
  assert.deepEqual(ev.timeAlternatives.map((a) => a.label), ['09:00', '21:00']);
});

test('withDate and withTime keep the duration', () => {
  const ev = parseEvent('Cumartesi 14:00 kahvaltı', NOW);
  const moved = withTime(withDate(ev, new Date(2026, 11, 20)), 10, 30);
  assert.equal(ymdhm(moved.start), '2026-12-20 10:30');
  assert.equal(ymdhm(moved.end), '2026-12-20 12:30');
  assert.equal(moved.confidence.date, 'high');
});

test('spans point at the original text', () => {
  const text = 'Arkadaşlar maçı 21:00\'e aldık, Ataşehir\'deyiz.';
  const ev = parseEvent(text, NOW);
  const parts = ev.spans.map((s) => `${s.kind}:${text.slice(s.start, s.end)}`);
  assert.ok(parts.some((p) => p.startsWith('time:21:00')), parts.join(' | '));
  assert.ok(parts.includes('place:Ataşehir\'deyiz'), parts.join(' | '));
});

test('a far event gets a day-before reminder', () => {
  const ev = parseEvent('8 Ocak 18:00 kahve', NOW);
  assert.ok(ev.alarmsMinutes.includes(1440));
});
