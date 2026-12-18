import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import { readImageText } from '@/lib/ocr';
import { Button, Card, Label } from '@/components/ui';
import { colors } from '@/theme';

const SAMPLE = "Cumartesi 14:00'te Moda'da kahvaltı, gelir misiniz?";

export default function Home() {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const open = (value: string, source: 'paste' | 'image' | 'sample') =>
    router.push({ pathname: '/capture', params: { text: value, source } });

  const paste = async () => {
    setProblem(null);
    const value = await Clipboard.getStringAsync();
    if (value.trim()) open(value, 'paste');
    else setProblem('Panoda yazı yok. Mesajı kopyalayıp tekrar dene.');
  };

  const pickImage = async () => {
    setProblem(null);
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', quality: 1 });
    if (res.canceled) return;
    setBusy(true);
    try {
      const value = await readImageText(res.assets[0].uri);
      if (value) open(value, 'image');
      else setProblem('Bu görselde okunabilir yazı bulamadık.');
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Görsel okunamadı.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View>
            <Text style={styles.brand}>Tarihle</Text>
            <Text style={styles.tagline}>Mesajdaki tarihi 2 dokunuşta takvimine ekle.</Text>
          </View>

          <Card style={{ gap: 12 }}>
            <Label>ÖNCE BİR DENE</Label>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Örnek mesajı dene"
              onPress={() => open(SAMPLE, 'sample')}
              style={({ pressed }) => [styles.bubble, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.bubbleName}>Selin</Text>
              <Text style={styles.bubbleText}>{SAMPLE}</Text>
            </Pressable>
            <Text style={styles.hint}>Mesaja dokun. Tarihi, saati ve yeri nasıl bulduğumuzu gör.</Text>
          </Card>

          <Card style={{ gap: 12 }}>
            <Label>MESAJI YAPIŞTIR</Label>
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="ör. Haftaya salı 15.30'da dişçi randevum var"
              placeholderTextColor={colors.muted}
              multiline
              style={styles.input}
              accessibilityLabel="Mesaj metni"
            />
            <Button label="Etkinliğe çevir" disabled={!text.trim()} onPress={() => open(text, 'paste')} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button label="Yapıştır" variant="outline" onPress={paste} style={{ flex: 1 }} />
              <Button label="Görsel seç" variant="outline" loading={busy} onPress={pickImage} style={{ flex: 1 }} />
            </View>
            {problem ? <Text style={styles.problem}>{problem}</Text> : null}
          </Card>

          <Card style={{ gap: 8 }}>
            <Label>EN HIZLI YOL</Label>
            <Text style={styles.body}>
              WhatsApp’ta mesaja uzun bas, <Text style={styles.bold}>Paylaş</Text>’a dokun ve listeden{' '}
              <Text style={styles.bold}>Tarihle</Text>’yi seç. Ekran görüntüleri ve davetiye fotoğrafları da olur.
            </Text>
            <Text style={styles.hint}>Görseller telefonunda okunur, hiçbir sunucuya gönderilmez.</Text>
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: 20, gap: 16 },
  brand: { fontSize: 32, fontWeight: '700', color: colors.ink, marginTop: 8 },
  tagline: { fontSize: 16, color: colors.muted, marginTop: 4 },
  bubble: { backgroundColor: colors.accentTint, borderRadius: 16, borderTopLeftRadius: 4, padding: 12, borderWidth: 2, borderColor: colors.accent },
  bubbleName: { fontSize: 13, fontWeight: '600', color: colors.accent, marginBottom: 2 },
  bubbleText: { fontSize: 16, lineHeight: 22, color: colors.ink },
  hint: { fontSize: 13, color: colors.muted, lineHeight: 18 },
  input: { minHeight: 96, borderWidth: 1, borderColor: '#C9CDD6', borderRadius: 12, padding: 12, fontSize: 16, color: colors.ink, textAlignVertical: 'top' },
  problem: { fontSize: 14, color: colors.danger },
  body: { fontSize: 15, lineHeight: 22, color: colors.ink2 },
  bold: { fontWeight: '700', color: colors.ink },
});
