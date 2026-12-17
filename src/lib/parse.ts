// Turkish natural-language event parser. Pure TypeScript with no React Native
// imports, so it runs under `node --test` as well as in the app.

export type Confidence = 'high' | 'low';
export type SpanKind = 'date' | 'time' | 'place';

export type Span = { start: number; end: number; kind: SpanKind };
export type DateAlternative = { label: string; date: Date };
export type TimeAlternative = { label: string; hour: number; minute: number };

export type EventKind =
  | 'sport' | 'meal' | 'meeting' | 'medical' | 'birthday' | 'wedding'
  | 'show' | 'exam' | 'flight' | 'class' | 'other';

export type ParsedEvent = {
  /** True when a date or a time was found. */
  found: boolean;
  title: string;
  start: Date | null;
  end: Date | null;
  allDay: boolean;
  location: string | null;
  kind: EventKind;
  /** Reminder offsets in minutes before the start. */
  alarmsMinutes: number[];
  confidence: { date: Confidence; time: Confidence; title: Confidence; location: Confidence };
  dateAlternatives: DateAlternative[];
  timeAlternatives: TimeAlternative[];
  spans: Span[];
};

const L = '\\p{L}';
const NOT_LETTER_BEFORE = `(?<![${L}\\d])`;
const NOT_LETTER_AFTER = `(?![${L}\\d])`;
const SUFFIX = `(?:['’]?[${L}]{0,6})?`;

const WEEKDAYS: [string, number][] = [
  ['pazartesi', 1], ['salı', 2], ['çarşamba', 3], ['perşembe', 4],
  ['cumartesi', 6], ['cuma', 5], ['pazar', 0],
];
const WEEKDAY_LABEL = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
const MONTHS = ['ocak', 'şubat', 'mart', 'nisan', 'mayıs', 'haziran', 'temmuz', 'ağustos', 'eylül', 'ekim', 'kasım', 'aralık'];
const MONTH_LABEL = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

// Valid weekday suffixes: "cumaya", "pazara", "salıya", "perşembeye", "pazartesine", "cumartesi günü".
const WEEKDAY_SUFFIX = `(?:['’]?(?:ya|ye|yı|yi|na|ne|nı|ni|ları|leri|sı|si|da|de|ta|te|dan|den|tan|ten|ki|a|e|ı|i))?`;

type KindRule = { test: RegExp; kind: EventKind; title: string; minutes: number };
const KIND_RULES: KindRule[] = [
  { test: /halı ?saha/u, kind: 'sport', title: 'Halı saha', minutes: 60 },
  { test: /(?<![\p{L}])maç/u, kind: 'sport', title: 'Maç', minutes: 120 },
  { test: /veli toplantı/u, kind: 'meeting', title: 'Veli toplantısı', minutes: 60 },
  { test: /diş ?hekim|dişçi/u, kind: 'medical', title: 'Diş hekimi', minutes: 30 },
  { test: /doktor|muayene|hastane/u, kind: 'medical', title: 'Doktor randevusu', minutes: 30 },
  { test: /doğum ?günü/u, kind: 'birthday', title: 'Doğum günü', minutes: 180 },
  { test: /düğün/u, kind: 'wedding', title: 'Düğün', minutes: 300 },
  { test: /nişan/u, kind: 'wedding', title: 'Nişan', minutes: 240 },
  { test: /kına/u, kind: 'wedding', title: 'Kına gecesi', minutes: 240 },
  { test: /uçuş|uçak|kalkış/u, kind: 'flight', title: 'Uçuş', minutes: 180 },
  { test: /sınav/u, kind: 'exam', title: 'Sınav', minutes: 120 },
  { test: /konser/u, kind: 'show', title: 'Konser', minutes: 180 },
  { test: /tiyatro/u, kind: 'show', title: 'Tiyatro', minutes: 150 },
  { test: /sinema|film/u, kind: 'show', title: 'Sinema', minutes: 150 },
  { test: /kahvaltı/u, kind: 'meal', title: 'Kahvaltı', minutes: 120 },
  { test: /akşam yemeği/u, kind: 'meal', title: 'Akşam yemeği', minutes: 120 },
  { test: /yemek/u, kind: 'meal', title: 'Yemek', minutes: 120 },
  { test: /kahve/u, kind: 'meal', title: 'Kahve', minutes: 60 },
  { test: /toplantı/u, kind: 'meeting', title: 'Toplantı', minutes: 60 },
  { test: /mülakat|görüşme/u, kind: 'meeting', title: 'Görüşme', minutes: 60 },
  { test: /ders(?![\p{L}])|kurs/u, kind: 'class', title: 'Ders', minutes: 60 },
  { test: /randevu/u, kind: 'other', title: 'Randevu', minutes: 60 },
  { test: /parti/u, kind: 'other', title: 'Parti', minutes: 180 },
];

const ALARMS: Record<EventKind, number[]> = {
  medical: [1440, 60], flight: [1440, 180], exam: [1440, 60], wedding: [1440, 120],
  birthday: [0], meeting: [15], class: [15], sport: [60], meal: [60], show: [90], other: [30],
};

const FILLER = new Set([
  'arkadaşlar', 'arkadaşlar,', 'millet', 'selam', 'merhaba', 'unutmayın', 'unutma', 'lütfen', 'gelir', 'misiniz',
  'misin', 'mi', 'mı', 'mu', 'mü', 'yapalım', 'bir', 've', 'de', 'da', 'ile', 'için', 'bu', 'şu', 'saat', 'olur',
  'herkes', 'gelsin', 'bekliyoruz', 'var', 'gelen', 'çok', 'sizi', 'özledim', 'ama', 'hadi', 'artık',
]);

function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}
function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}
function isoDay(jsDay: number): number {
  return jsDay === 0 ? 7 : jsDay;
}
export function dateLabel(d: Date): string {
  return `${WEEKDAY_LABEL[d.getDay()]} ${d.getDate()} ${MONTH_LABEL[d.getMonth()]}`;
}
function pad(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}
export function timeLabel(h: number, m: number): string {
  return `${pad(h)}:${pad(m)}`;
}

type DateHit = { date: Date; confidence: Confidence; alternatives: DateAlternative[]; span: Span };
type TimeHit = {
  hour: number; minute: number; confidence: Confidence; alternatives: TimeAlternative[];
  span: Span; endHour?: number; endMinute?: number;
};

function overlaps(a: Span, spans: Span[]): boolean {
  return spans.some((s) => a.start < s.end && s.start < a.end);
}

function findDate(lower: string, now: Date, taken: Span[], hasTimeHint: () => TimeHit | null): DateHit | null {
  const today = startOfDay(now);

  // 1. Absolute day + month name: "15 aralık", "3 Ocak 2027".
  const monthRe = new RegExp(`${NOT_LETTER_BEFORE}(\\d{1,2})\\s*(${MONTHS.join('|')})${SUFFIX}(?:\\s+(\\d{4}))?`, 'u');
  let m = monthRe.exec(lower);
  if (m) {
    const day = Number(m[1]);
    const month = MONTHS.indexOf(m[2]);
    if (day >= 1 && day <= 31) {
      let year = m[3] ? Number(m[3]) : today.getFullYear();
      let date = new Date(year, month, day);
      if (!m[3] && date < addDays(today, -1)) date = new Date(++year, month, day);
      return { date, confidence: 'high', alternatives: [], span: { start: m.index, end: m.index + m[0].length, kind: 'date' } };
    }
  }

  // 2. Numeric date: "15.12.2026", "15/12", "15.12" (only when it cannot be a time).
  const numRe = new RegExp(`${NOT_LETTER_BEFORE}(\\d{1,2})([./])(\\d{1,2})(?:\\2(\\d{2,4}))?${NOT_LETTER_AFTER}`, 'gu');
  while ((m = numRe.exec(lower))) {
    const a = Number(m[1]);
    const b = Number(m[3]);
    const before = lower.slice(Math.max(0, m.index - 6), m.index);
    const after = lower.slice(m.index + m[0].length, m.index + m[0].length + 4);
    const looksLikeTime = !m[4] && m[2] === '.' && (b > 12 || /saat\s*$/u.test(before) || /^['’]?(?:de|da|te|ta|ye|ya|e|a)/u.test(after));
    if (looksLikeTime) continue;
    if (a < 1 || a > 31 || b < 1 || b > 12) continue;
    let year = m[4] ? Number(m[4].length === 2 ? `20${m[4]}` : m[4]) : today.getFullYear();
    let date = new Date(year, b - 1, a);
    if (!m[4] && date < addDays(today, -1)) date = new Date(++year, b - 1, a);
    return { date, confidence: 'high', alternatives: [], span: { start: m.index, end: m.index + m[0].length, kind: 'date' } };
  }

  // 3. "ayın 15'i".
  m = new RegExp(`ayın\\s+(\\d{1,2})${SUFFIX}`, 'u').exec(lower);
  if (m) {
    const day = Number(m[1]);
    let date = new Date(today.getFullYear(), today.getMonth(), day);
    if (date < today) date = new Date(today.getFullYear(), today.getMonth() + 1, day);
    return { date, confidence: 'high', alternatives: [], span: { start: m.index, end: m.index + m[0].length, kind: 'date' } };
  }

  // 4. Relative words.
  const rel: [RegExp, number][] = [
    [/yarından sonra|öbür gün|ertesi gün/u, 2],
    [/yarın/u, 1],
    [/bugün|bu akşam|bu gece|bu sabah|bu öğle/u, 0],
  ];
  for (const [re, n] of rel) {
    m = new RegExp(`${NOT_LETTER_BEFORE}(?:${re.source})`, 'u').exec(lower);
    if (m) {
      // "bu akşam" etc.: keep only "bu" in the date span so the period word can still set the time.
      const len = m[0].startsWith('bu ') ? 2 : m[0].length;
      return { date: addDays(today, n), confidence: 'high', alternatives: [], span: { start: m.index, end: m.index + len, kind: 'date' } };
    }
  }
  m = new RegExp(`${NOT_LETTER_BEFORE}(\\d{1,2})\\s*(gün|hafta)\\s+sonra`, 'u').exec(lower);
  if (m) {
    const n = Number(m[1]) * (m[2] === 'hafta' ? 7 : 1);
    return { date: addDays(today, n), confidence: 'high', alternatives: [], span: { start: m.index, end: m.index + m[0].length, kind: 'date' } };
  }

  // 5. Weekday names, with optional modifiers in front.
  const wdRe = new RegExp(`${NOT_LETTER_BEFORE}(${WEEKDAYS.map((w) => w[0]).join('|')})${WEEKDAY_SUFFIX}${NOT_LETTER_AFTER}`, 'u');
  m = wdRe.exec(lower);
  if (m) {
    const target = WEEKDAYS.find((w) => w[0] === m![1])![1];
    const before = lower.slice(Math.max(0, m.index - 22), m.index);
    let start = m.index;
    const mod = /(haftaya|gelecek hafta(?:ki)?|önümüzdeki hafta(?:ki)?|öbür hafta(?:ki)?|önümüzdeki|bu hafta(?:ki)?|bu)\s*$/u.exec(before);
    if (mod) start = m.index - mod[0].length;
    const span: Span = { start, end: m.index + m[0].length, kind: 'date' };
    const thisWeekMonday = addDays(today, 1 - isoDay(today.getDay()));
    const inWeek = (weekOffset: number) => addDays(thisWeekMonday, weekOffset * 7 + isoDay(target) - 1);
    if (mod && /^(haftaya|gelecek|önümüzdeki hafta)/u.test(mod[1])) {
      return { date: inWeek(1), confidence: 'high', alternatives: [], span };
    }
    if (mod && /^öbür/u.test(mod[1])) {
      return { date: inWeek(2), confidence: 'high', alternatives: [], span };
    }
    let diff = (target - today.getDay() + 7) % 7;
    let confidence: Confidence = 'high';
    if (diff === 0) {
      // Same weekday as today: today if the time is still ahead, otherwise next week.
      const t = hasTimeHint();
      const stillAhead = t ? t.hour * 60 + t.minute > now.getHours() * 60 + now.getMinutes() : false;
      diff = stillAhead ? 0 : 7;
      confidence = 'low';
    }
    const date = addDays(today, diff);
    const other = addDays(date, diff === 0 ? 7 : 7);
    return {
      date, confidence, span,
      alternatives: [{ label: dateLabel(date), date }, { label: dateLabel(other), date: other }],
    };
  }

  // 6. "hafta sonu" – upcoming Saturday, ambiguous with Sunday.
  m = new RegExp(`${NOT_LETTER_BEFORE}(?:bu\\s+)?hafta\\s?sonu${SUFFIX}`, 'u').exec(lower);
  if (m) {
    const toSat = (6 - today.getDay() + 7) % 7;
    const sat = today.getDay() === 0 ? today : addDays(today, toSat);
    const sun = today.getDay() === 0 ? today : addDays(sat, 1);
    return {
      date: sat, confidence: 'low', span: { start: m.index, end: m.index + m[0].length, kind: 'date' },
      alternatives: today.getDay() === 0 ? [{ label: dateLabel(sun), date: sun }] : [{ label: dateLabel(sat), date: sat }, { label: dateLabel(sun), date: sun }],
    };
  }

  // 7. "haftaya" alone.
  m = new RegExp(`${NOT_LETTER_BEFORE}haftaya${NOT_LETTER_AFTER}`, 'u').exec(lower);
  if (m) {
    const date = addDays(today, 7);
    return { date, confidence: 'low', alternatives: [], span: { start: m.index, end: m.index + m[0].length, kind: 'date' } };
  }
  void taken;
  return null;
}

type Period = 'sabah' | 'öğle' | 'öğleden sonra' | 'akşam' | 'gece' | 'ikindi';
const PERIOD_DEFAULT: Record<Period, [number, number]> = {
  sabah: [9, 0], öğle: [12, 30], 'öğleden sonra': [15, 0], ikindi: [16, 0], akşam: [19, 0], gece: [21, 0],
};

function applyPeriod(h: number, p: Period | null): number {
  if (!p) return h;
  if ((p === 'akşam' || p === 'öğleden sonra' || p === 'ikindi') && h < 12) return h + 12;
  if (p === 'gece' && h >= 7 && h < 12) return h + 12;
  if (p === 'öğle' && h >= 1 && h <= 5) return h + 12;
  return h;
}

function normalizePeriod(word: string): Period {
  if (word.startsWith('öğleden')) return 'öğleden sonra';
  if (word.startsWith('öğle')) return 'öğle';
  return word as Period;
}

function findTime(lower: string, taken: Span[]): TimeHit | null {
  const periodRe = /(sabah|öğleden sonra|öğlen|öğle|ikindi|akşam|gece)/u;
  const periodBefore = (idx: number): Period | null => {
    const m = new RegExp(`(${periodRe.source})\\s*(?:saat\\s*)?$`, 'u').exec(lower.slice(Math.max(0, idx - 20), idx));
    return m ? normalizePeriod(m[1]) : null;
  };
  const rangeAfter = (endIdx: number) => {
    const rest = lower.slice(endIdx, endIdx + 30);
    const r = /^\s*(?:['’]?(?:den|dan|ten|tan))?\s*(?:-|–|ile|ila|ilâ)?\s*(\d{1,2})[:.](\d{2})/u.exec(rest);
    if (r && /^\s*(?:['’]?(?:den|dan|ten|tan)|-|–|ile|ila)/u.test(rest)) {
      const eh = Number(r[1]);
      const em = Number(r[2]);
      if (eh <= 23 && em <= 59) return { endHour: eh, endMinute: em, len: r[0].length };
    }
    return null;
  };

  // 1. hh:mm / hh.mm
  const hm = new RegExp(`${NOT_LETTER_BEFORE}(\\d{1,2})[:.](\\d{2})${NOT_LETTER_AFTER}`, 'gu');
  let m: RegExpExecArray | null;
  while ((m = hm.exec(lower))) {
    const span: Span = { start: m.index, end: m.index + m[0].length, kind: 'time' };
    if (overlaps(span, taken)) continue;
    let h = Number(m[1]);
    const min = Number(m[2]);
    if (h > 23 || min > 59) continue;
    const p = periodBefore(m.index);
    h = applyPeriod(h, p);
    const range = rangeAfter(span.end);
    if (range) span.end += range.len;
    const suffix = /^['’]?[\p{L}]{0,5}/u.exec(lower.slice(span.end));
    if (suffix) span.end += suffix[0].length;
    return { hour: h, minute: min, confidence: 'high', alternatives: [], span, endHour: range?.endHour, endMinute: range?.endMinute };
  }

  // 2. "saat 3", "akşam 8", "sabah 9 buçuk", "3 buçukta"
  const hourRe = new RegExp(`${NOT_LETTER_BEFORE}(?<lead>saat|sabah|öğleden sonra|öğlen|öğle|ikindi|akşam|gece)\\s*(?:saat\\s*)?(?<h>\\d{1,2})(?<half>\\s*buçuk)?(?:['’]?[${L}]{0,5})`, 'u');
  const halfRe = new RegExp(`${NOT_LETTER_BEFORE}(?<h>\\d{1,2})(?<half>\\s*buçuk)[${L}]{0,4}`, 'u');
  // Bare "9'da" / "3'te": an hour with a locative suffix.
  const bareRe = new RegExp(`${NOT_LETTER_BEFORE}(?<h>\\d{1,2})['’](?:de|da|te|ta)${NOT_LETTER_AFTER}`, 'u');
  m = hourRe.exec(lower) ?? halfRe.exec(lower) ?? bareRe.exec(lower);
  if (m && m.groups) {
    const lead = m.groups.lead ?? '';
    const h = Number(m.groups.h);
    const min = m.groups.half ? 30 : 0;
    if (h <= 23) {
      const p: Period | null = lead && lead !== 'saat' ? normalizePeriod(lead) : periodBefore(m.index);
      const span: Span = { start: m.index, end: m.index + m[0].length, kind: 'time' };
      if (!overlaps(span, taken)) {
        if (p) return { hour: applyPeriod(h, p), minute: min, confidence: 'high', alternatives: [], span };
        if (h >= 12) return { hour: h, minute: min, confidence: 'high', alternatives: [], span };
        // No period word: guess and offer the other half of the day.
        const guess = h >= 1 && h <= 7 ? h + 12 : h;
        const other = guess >= 12 ? guess - 12 : guess + 12;
        return {
          hour: guess, minute: min, confidence: 'low', span,
          alternatives: [
            { label: timeLabel(guess, min), hour: guess, minute: min },
            { label: timeLabel(other, min), hour: other, minute: min },
          ],
        };
      }
    }
  }

  // 3. A period word alone: "yarın akşam".
  m = new RegExp(`${NOT_LETTER_BEFORE}(${periodRe.source})${NOT_LETTER_AFTER}`, 'u').exec(lower);
  if (m) {
    const p = normalizePeriod(m[1]);
    const [h, min] = PERIOD_DEFAULT[p];
    return {
      hour: h, minute: min, confidence: 'low', span: { start: m.index, end: m.index + m[0].length, kind: 'time' },
      alternatives: [],
    };
  }
  return null;
}

const PLACE_WORDS = /(tesis|kafe|cafe|restoran|restaurant|salon|hastane|okul|avm|park|stad|arena|merkez|kulüp|otel|lokanta|bahçe|sahne|üniversite|fakülte|kampüs|meydan|ev(?![\p{L}]))/iu;

function findLocation(original: string, lower: string, taken: Span[]): { text: string; span: Span; confidence: Confidence } | null {
  // Explicit "Yer: X" / "Adres: X".
  let m = /(?:yer|adres|konum)\s*[:\-]\s*([^\n,.;]+)/u.exec(lower);
  if (m) {
    const start = m.index + m[0].length - m[1].length;
    return { text: original.slice(start, start + m[1].length).trim(), span: { start, end: start + m[1].length, kind: 'place' }, confidence: 'high' };
  }
  const banned = new Set([...WEEKDAYS.map((w) => w[0]), ...MONTHS, 'bugün', 'yarın', 'saat']);
  // Capitalised words followed by a locative suffix: "Moda'da", "Ataşehir'deyiz", "Kadıköy Spor Tesisi'nde".
  const locRe = /((?:\p{Lu}[\p{L}\d&]*\s){0,3}\p{Lu}[\p{L}\d&]*)['’]n?(?:d|t)(?:a|e)[\p{L}]*/gu;
  while ((m = locRe.exec(original))) {
    const words = m[1].split(/\s+/);
    // Drop a leading sentence-start word that is not part of the name ("Arkadaşlar Moda'da").
    while (words.length > 1 && FILLER.has(words[0].toLocaleLowerCase('tr'))) words.shift();
    const name = words.join(' ');
    if (banned.has(name.toLocaleLowerCase('tr'))) continue;
    const start = m.index + (m[1].length - name.length);
    const span: Span = { start, end: m.index + m[0].length, kind: 'place' };
    if (overlaps(span, taken)) continue;
    return { text: name, span, confidence: 'high' };
  }
  // Capitalised sequence that contains a venue word: "Kadıköy Spor Tesisi".
  const capRe = /(?:\p{Lu}[\p{L}\d&]*\s?){2,4}/gu;
  while ((m = capRe.exec(original))) {
    const text = m[0].trim();
    if (!PLACE_WORDS.test(text)) continue;
    const span: Span = { start: m.index, end: m.index + text.length, kind: 'place' };
    if (overlaps(span, taken)) continue;
    return { text, span, confidence: 'low' };
  }
  void lower;
  return null;
}

function capitalize(s: string): string {
  return s ? s.charAt(0).toLocaleUpperCase('tr') + s.slice(1) : s;
}

function fallbackTitle(original: string, spans: Span[]): string {
  let out = '';
  let i = 0;
  for (const s of [...spans].sort((a, b) => a.start - b.start)) {
    out += original.slice(i, s.start) + ' ';
    i = Math.max(i, s.end);
  }
  out += original.slice(i);
  const words = out
    .replace(/https?:\/\/\S+/gu, ' ')
    .split(/[\s,.!?;:()"“”]+/u)
    .filter((w) => w && !FILLER.has(w.toLocaleLowerCase('tr')) && !/^\d+$/u.test(w));
  return capitalize(words.slice(0, 4).join(' ')) || 'Etkinlik';
}

export function parseEvent(text: string, now: Date = new Date()): ParsedEvent {
  const original = text.trim();
  const lower = original.toLocaleLowerCase('tr');
  const spans: Span[] = [];

  // Times are found first so that "14.30" is never read as a date, but the date
  // is needed for the same-weekday rule, so findDate gets a lazy time lookup.
  let timeHit: TimeHit | null | undefined;
  const getTime = () => (timeHit === undefined ? (timeHit = findTime(lower, spans)) : timeHit);

  const dateHit = findDate(lower, now, spans, getTime);
  if (dateHit) spans.push(dateHit.span);
  timeHit = findTime(lower, spans);
  if (timeHit) spans.push(timeHit.span);
  const loc = findLocation(original, lower, spans);
  if (loc) spans.push(loc.span);

  const rule = KIND_RULES.find((r) => r.test.test(lower));
  const kind: EventKind = rule?.kind ?? 'other';
  const title = rule ? rule.title : fallbackTitle(original, spans);

  let start: Date | null = null;
  let end: Date | null = null;
  let allDay = false;
  let dateConfidence: Confidence = dateHit?.confidence ?? 'low';
  let dateAlternatives = dateHit?.alternatives ?? [];

  if (dateHit || timeHit) {
    let day = dateHit ? dateHit.date : startOfDay(now);
    if (!dateHit && timeHit) {
      // Time only: today if still ahead, else tomorrow.
      const ahead = timeHit.hour * 60 + timeHit.minute > now.getHours() * 60 + now.getMinutes();
      if (!ahead) day = addDays(day, 1);
      const alt = ahead ? addDays(day, 1) : day;
      dateAlternatives = [{ label: dateLabel(day), date: day }, { label: dateLabel(alt), date: alt }];
      dateConfidence = 'low';
    }
    if (timeHit) {
      start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), timeHit.hour, timeHit.minute);
      if (timeHit.endHour !== undefined) {
        end = new Date(day.getFullYear(), day.getMonth(), day.getDate(), timeHit.endHour, timeHit.endMinute ?? 0);
        if (end <= start) end = new Date(end.getTime() + 24 * 3600 * 1000);
      } else {
        end = new Date(start.getTime() + (rule?.minutes ?? 60) * 60 * 1000);
      }
    } else {
      allDay = true;
      start = day;
      end = addDays(day, 1);
    }
  }

  // Minutes before the start. All-day events get a reminder at 09:00 on the day,
  // which is 540 minutes after midnight, so -540.
  let alarms = allDay ? [-540] : [...ALARMS[kind]];
  if (start && !allDay && start.getTime() - now.getTime() > 2 * 86400000 && !alarms.includes(1440)) alarms = [1440, ...alarms];

  return {
    found: Boolean(dateHit || timeHit),
    title,
    start,
    end,
    allDay,
    location: loc?.text ?? null,
    kind,
    alarmsMinutes: alarms,
    confidence: {
      date: dateConfidence,
      time: timeHit ? timeHit.confidence : 'low',
      title: rule ? 'high' : 'low',
      location: loc?.confidence ?? 'low',
    },
    dateAlternatives,
    timeAlternatives: timeHit?.alternatives ?? [],
    spans: spans.sort((a, b) => a.start - b.start),
  };
}

/** Replace the date of a parsed event, keeping its time and duration. */
export function withDate(ev: ParsedEvent, date: Date): ParsedEvent {
  if (!ev.start || !ev.end) return ev;
  const dur = ev.end.getTime() - ev.start.getTime();
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), ev.start.getHours(), ev.start.getMinutes());
  return { ...ev, start, end: new Date(start.getTime() + dur), confidence: { ...ev.confidence, date: 'high' } };
}

/** Replace the time of a parsed event, keeping its date and duration. */
export function withTime(ev: ParsedEvent, hour: number, minute: number): ParsedEvent {
  if (!ev.start || !ev.end) return ev;
  const dur = ev.allDay ? 3600000 : ev.end.getTime() - ev.start.getTime();
  const start = new Date(ev.start.getFullYear(), ev.start.getMonth(), ev.start.getDate(), hour, minute);
  return { ...ev, allDay: false, start, end: new Date(start.getTime() + dur), confidence: { ...ev.confidence, time: 'high' } };
}
