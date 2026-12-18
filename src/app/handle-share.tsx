import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { clearSharedPayloads, useIncomingShare } from 'expo-sharing';
import { readImageText } from '@/lib/ocr';
import { Button } from '@/components/ui';
import { colors } from '@/theme';

export default function HandleShare() {
  const { resolvedSharedPayloads, isResolving, error } = useIncomingShare();
  const [readProblem, setProblem] = useState<string | null>(null);
  const problem = error ? 'Paylaşılan içerik okunamadı.' : readProblem;

  useEffect(() => {
    if (isResolving || error) return;
    const payload = resolvedSharedPayloads[0];
    if (!payload) return;
    let cancelled = false;
    (async () => {
      try {
        let text: string;
        let source: 'share' | 'image' = 'share';
        if (payload.contentType === 'image' && payload.contentUri) {
          source = 'image';
          text = await readImageText(payload.contentUri);
        } else {
          text = payload.value;
        }
        clearSharedPayloads();
        if (cancelled) return;
        if (!text.trim()) {
          setProblem('Bu görselde okunabilir yazı bulamadık.');
          return;
        }
        router.replace({ pathname: '/capture', params: { text, source } });
      } catch (e) {
        if (!cancelled) setProblem(e instanceof Error ? e.message : 'Bir şeyler ters gitti.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [resolvedSharedPayloads, isResolving, error]);

  return (
    <SafeAreaView style={styles.root}>
      {problem ? (
        <View style={styles.center}>
          <Text style={styles.title}>{problem}</Text>
          <Button label="Ana ekrana dön" onPress={() => router.replace('/')} style={{ alignSelf: 'stretch' }} />
        </View>
      ) : (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.accent} />
          <Text style={styles.sub}>Okunuyor…</Text>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  title: { fontSize: 18, fontWeight: '600', color: colors.ink, textAlign: 'center' },
  sub: { fontSize: 15, color: colors.muted },
});
