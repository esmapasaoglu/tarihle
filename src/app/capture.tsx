import { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import type { ExpoCalendar, ExpoCalendarEvent } from 'expo-calendar';
import { dateLabel, parseEvent, timeLabel, withDate, withTime, type ParsedEvent } from '@/lib/parse';
import {
  conflictsFor, hasCalendarPermission, requestCalendarPermission, saveEvent, writableCalendars,
} from '@/lib/calendar';
import { Button, Card, Chip, HighlightedText, Label } from '@/components/ui';
import { colors } from '@/theme';

const QUICK_TIMES: [number, number][] = [[9, 0], [12, 30], [19, 0], [20, 0]];

function addDays(d: Date, n: number) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

function reminderText(minutes: number[]): string {
  const one = (m: number) => {
    if (m === -540) return 'o gün 09:00';
    if (m === 0) return 'başlarken';
    if (m % 1440 === 0) return `${m / 1440} gün önce`;
    if (m % 60 === 0) return `${m / 60} saat önce`;
    return `${m} dk önce`;
  };
  return minutes.length ? minutes.map(one).join(' ve ') : 'yok';
}

function quickDates(now: Date): { label: string; date: Date }[] {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const toSat = (6 - today.getDay() + 7) % 7 || 7;
  return [
    { label: 'Bugün', date: today },
    { label: 'Yarın', date: addDays(today, 1) },
    { label: 'Cumartesi', date: addDays(today, toSat) },
    { label: 'Pazar', date: addDays(today, toSat + 1) },
  ];
}

export default function Capture() {
  const params = useLocalSearchParams<{ text?: string; source?: string }>();
  const [text, setText] = useState(params.text ?? '');
  const [editingText, setEditingText] = useState(false);
  const parsed = useMemo(() => parseEvent(text), [text]);

  const [ev, setEv] = useState<ParsedEvent | null>(parsed.found ? parsed : null);
  const [title, setTitle] = useState(parsed.title);
  const [location, setLocation] = useState(parsed.location ?? '');

  // Editing the source text re-reads it and resets the card.
  const changeText = (value: string) => {
    setText(value);
    const next = parseEvent(value);
    setEv(next.found ? next : null);
    setTitle(next.title);
    setLocation(next.location ?? '');
  };

  const [calendars, setCalendars] = useState<ExpoCalendar[]>([]);
  const [calendarId, setCalendarId] = useState<string | null>(null);
  // Conflicts are stored with the range they were looked up for, so a stale answer is never shown.
  const [conflictState, setConflictState] = useState<{ key: string; titles: string[] }>({ key: '', titles: [] });
  const conflictKey = ev?.start && ev.end && !ev.allDay ? `${ev.start.getTime()}-${ev.end.getTime()}` : '';
  const conflicts = conflictKey && conflictState.key === conflictKey ? conflictState.titles : [];
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<ExpoCalendarEvent | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [denied, setDenied] = useState(false);

  const loadCalendars = async () => {
    const list = await writableCalendars();
    setCalendars(list);
    setCalendarId((cur) => cur ?? list[0]?.id ?? null);
    return list;
  };

  useEffect(() => {
    hasCalendarPermission().then((ok) => (ok ? loadCalendars() : null)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!conflictKey || !ev?.start || !ev.end || calendars.length === 0) return;
    let cancelled = false;
    conflictsFor(calendars, ev.start, ev.end)
      .then((titles) => !cancelled && setConflictState({ key: conflictKey, titles }))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [conflictKey, ev, calendars]);

  const pickManualDate = (date: Date) => {
    const base = ev ?? { ...parseEvent('bugün'), title: parsed.title, location: parsed.location, kind: parsed.kind };
    setEv(withDate(base, date));
  };

  const save = async () => {
    if (!ev) return;
    setProblem(null);
    setSaving(true);
    try {
      let list = calendars;
      if (list.length === 0) {
        const ok = await requestCalendarPermission();
        if (!ok) {
          setDenied(true);
          return;
        }
        list = await loadCalendars();
      }
      const cal = list.find((c) => c.id === calendarId) ?? list[0];
      if (!cal) {
        setProblem('Yazılabilir bir takvim bulunamadı. Telefonuna bir Google hesabı ekli mi?');
        return;
      }
      const created = await saveEvent(cal, ev, title, location || null, text);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setSaved(created);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Kaydedilemedi.');
    } finally {
      setSaving(false);
    }
  };

  const undo = async () => {
    if (!saved) return;
    try {
      await saved.delete();
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      setSaved(null);
    } catch {
      setProblem('Geri alınamadı. Etkinliği takviminden silebilirsin.');
    }
  };

  const done = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (saved && ev?.start) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.doneWrap}>
          <View style={styles.doneCircle}>
            <Text style={styles.doneCheck}>✓</Text>
          </View>
          <Text style={styles.doneTitle}>{title || 'Etkinlik'} eklendi</Text>
          <Text style={styles.doneSub}>
            {dateLabel(ev.start)}
            {ev.allDay ? ' · Tüm gün' : ` · ${timeLabel(ev.start.getHours(), ev.start.getMinutes())}`}
            {location ? ` · ${location}` : ''}
          </Text>
          <Text style={styles.doneSub}>Hatırlatma: {reminderText(ev.alarmsMinutes)}</Text>
        </View>
        <View style={styles.footer}>
          <Button label="Takvimde aç" variant="outline" onPress={() => saved.openInCalendar().catch(() => {})} />
          <Button label="Bitti" onPress={done} />
          <View style={styles.toast}>
            <Text style={styles.toastText}>Takvimine eklendi</Text>
            <Pressable accessibilityRole="button" onPress={undo} style={styles.toastBtn}>
              <Text style={styles.toastBtnText}>Geri al</Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const lowDate = ev && ev.confidence.date === 'low' && ev.dateAlternatives.length > 1;
  const lowTime = ev && !ev.allDay && ev.confidence.time === 'low' && ev.timeAlternatives.length > 1;

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Kapat" onPress={done} style={styles.iconBtn}>
          <Text style={styles.close}>✕</Text>
        </Pressable>
        <Text style={styles.topTitle}>{ev ? 'Yakalandı' : 'Tarih bulunamadı'}</Text>
        <View style={styles.iconBtn} />
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Label>GELEN MESAJ</Label>
          <Card>
            {editingText ? (
              <TextInput value={text} onChangeText={changeText} multiline autoFocus style={styles.textEdit} accessibilityLabel="Mesaj metni" />
            ) : (
              <HighlightedText text={text} spans={parsed.spans} />
            )}
            <Pressable accessibilityRole="button" onPress={() => setEditingText((v) => !v)} style={styles.linkBtn}>
              <Text style={styles.link}>{editingText ? 'Tamam' : 'Metni düzenle'}</Text>
            </Pressable>
          </Card>

          {!ev ? (
            <Card style={{ gap: 10 }}>
              <Text style={styles.body}>Bu mesajda tarih ya da saat bulamadık. Bir gün seç, gerisini birlikte doldururuz.</Text>
              <View style={styles.chips}>
                {quickDates(new Date()).map((q) => (
                  <Chip key={q.label} label={q.label} selected={false} onPress={() => pickManualDate(q.date)} />
                ))}
              </View>
            </Card>
          ) : (
            <>
              <Label>ETKİNLİK</Label>
              <Card style={{ paddingVertical: 4 }}>
                <View style={styles.row}>
                  <Text style={styles.rowLabel}>Başlık</Text>
                  <TextInput value={title} onChangeText={setTitle} style={styles.rowInput} accessibilityLabel="Başlık" />
                </View>
                <View style={styles.row}>
                  <Text style={styles.rowLabel}>Tarih</Text>
                  <View style={{ flex: 1, gap: 8 }}>
                    <Text style={[styles.value, lowDate && styles.unsure]}>{ev.start ? dateLabel(ev.start) : ''}</Text>
                    {lowDate ? (
                      <View style={styles.chips}>
                        {ev.dateAlternatives.map((a) => (
                          <Chip key={a.label} label={a.label} selected={ev.start?.toDateString() === a.date.toDateString()} onPress={() => setEv(withDate(ev, a.date))} />
                        ))}
                      </View>
                    ) : null}
                  </View>
                </View>
                <View style={styles.row}>
                  <Text style={styles.rowLabel}>Saat</Text>
                  <View style={{ flex: 1, gap: 8 }}>
                    <Text style={[styles.value, (lowTime || ev.allDay) && styles.unsure]}>
                      {ev.allDay || !ev.start ? 'Tüm gün' : timeLabel(ev.start.getHours(), ev.start.getMinutes())}
                      {ev.end && !ev.allDay ? ` – ${timeLabel(ev.end.getHours(), ev.end.getMinutes())}` : ''}
                    </Text>
                    {lowTime ? (
                      <View style={styles.chips}>
                        {ev.timeAlternatives.map((a) => (
                          <Chip key={a.label} label={a.label} selected={ev.start?.getHours() === a.hour} onPress={() => setEv(withTime(ev, a.hour, a.minute))} />
                        ))}
                      </View>
                    ) : null}
                    {ev.allDay || (ev.confidence.time === 'low' && !lowTime) ? (
                      <View style={styles.chips}>
                        {QUICK_TIMES.map(([h, m]) => (
                          <Chip key={`${h}${m}`} label={timeLabel(h, m)} selected={!ev.allDay && ev.start?.getHours() === h && ev.start?.getMinutes() === m} onPress={() => setEv(withTime(ev, h, m))} />
                        ))}
                      </View>
                    ) : null}
                  </View>
                </View>
                <View style={styles.row}>
                  <Text style={styles.rowLabel}>Yer</Text>
                  <TextInput value={location} onChangeText={setLocation} placeholder="Ekle" placeholderTextColor={colors.muted} style={styles.rowInput} accessibilityLabel="Yer" />
                </View>
                <View style={[styles.row, { borderBottomWidth: 0 }]}>
                  <Text style={styles.rowLabel}>Hatırlat</Text>
                  <Text style={[styles.value, { flex: 1 }]}>{reminderText(ev.alarmsMinutes)}</Text>
                </View>
              </Card>

              {conflicts.length > 0 ? (
                <View style={styles.conflict}>
                  <Text style={styles.conflictText}>Bu saatte takviminde “{conflicts[0]}” var{conflicts.length > 1 ? ` ve ${conflicts.length - 1} etkinlik daha` : ''}.</Text>
                </View>
              ) : null}

              {calendars.length > 1 ? (
                <View style={{ gap: 8 }}>
                  <Label>HANGİ TAKVİME</Label>
                  <View style={styles.chips}>
                    {calendars.map((c) => (
                      <Chip key={c.id} label={c.title} selected={c.id === calendarId} onPress={() => setCalendarId(c.id)} />
                    ))}
                  </View>
                </View>
              ) : null}
            </>
          )}

          {denied ? (
            <Card style={{ gap: 10 }}>
              <Text style={styles.body}>Etkinliği ekleyebilmemiz için takvim izni gerekiyor. Ayarlardan izin verebilirsin.</Text>
              <Button label="Ayarları aç" variant="outline" onPress={() => Linking.openSettings()} />
            </Card>
          ) : null}
          {problem ? <Text style={styles.problem}>{problem}</Text> : null}
        </ScrollView>
        {ev ? (
          <View style={styles.footer}>
            <Button label="Takvimime ekle" loading={saving} onPress={save} />
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8 },
  iconBtn: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  close: { fontSize: 20, color: colors.ink },
  topTitle: { fontSize: 16, fontWeight: '600', color: colors.ink },
  scroll: { padding: 20, paddingTop: 8, gap: 12 },
  textEdit: { fontSize: 17, lineHeight: 26, color: colors.ink, minHeight: 80, textAlignVertical: 'top' },
  linkBtn: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  link: { color: colors.accent, fontSize: 14, fontWeight: '500' },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#EEF0F3' },
  rowLabel: { width: 64, fontSize: 13, color: colors.muted, paddingTop: 3 },
  rowInput: { flex: 1, fontSize: 16, fontWeight: '600', color: colors.ink, padding: 0 },
  value: { fontSize: 16, fontWeight: '600', color: colors.ink },
  unsure: { textDecorationLine: 'underline', textDecorationStyle: 'dotted', textDecorationColor: colors.muted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  conflict: { backgroundColor: colors.highlight, borderRadius: 14, padding: 12 },
  conflictText: { fontSize: 14, color: colors.warnInk },
  body: { fontSize: 15, lineHeight: 22, color: colors.ink2 },
  problem: { fontSize: 14, color: colors.danger },
  footer: { padding: 20, paddingTop: 8, gap: 8 },
  doneWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 24 },
  doneCircle: { width: 88, height: 88, borderRadius: 44, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  doneCheck: { color: '#FFFFFF', fontSize: 44, fontWeight: '700' },
  doneTitle: { fontSize: 24, fontWeight: '700', color: colors.ink, textAlign: 'center' },
  doneSub: { fontSize: 15, color: colors.muted, textAlign: 'center' },
  toast: { backgroundColor: colors.ink, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 16, padding: 4 },
  toastText: { color: '#FFFFFF', fontSize: 14 },
  toastBtn: { minHeight: 44, paddingHorizontal: 14, justifyContent: 'center' },
  toastBtnText: { color: '#B8C3FF', fontSize: 15, fontWeight: '600' },
});
