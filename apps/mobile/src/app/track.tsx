import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { Notice, PrimaryButton, Screen } from '@/components/ui';
import { getPublicReport } from '@/lib/api';
import { colors, radius, spacing, typography } from '@/theme';

export default function TrackScreen() {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    const trimmed = code.trim();
    if (trimmed.length < 3) {
      setError('Takip kodunu gir. Örnek: YY-7K3M9Q');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const report = await getPublicReport(trimmed);
      if (!report) {
        setError('Bu kodla bir ihbar bulamadık. Kodu kontrol edip tekrar dene.');
        return;
      }
      router.replace(`/report-detail?code=${encodeURIComponent(report.trackingCode)}`);
    } catch {
      setError('Şu anda bağlanamıyoruz. İnternetini kontrol edip tekrar dene.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.flex}
    >
      <Screen edges={['bottom']} style={styles.root}>
        <View style={styles.content}>
          <View style={styles.hero}>
            <View style={styles.icon}>
              <Ionicons name="key-outline" size={28} color={colors.ink} />
            </View>
            <Text style={styles.title}>Takip kodunu gir</Text>
            <Text style={styles.subtitle}>
              İhbar verirken sana verdiğimiz 8 karakterlik kodu yaz. Hesap açmana gerek yok.
            </Text>
          </View>

          <View style={styles.inputWrap}>
            <TextInput
              value={code}
              onChangeText={(value) => {
                setCode(value.toUpperCase());
                setError(null);
              }}
              placeholder="YY-7K3M9Q"
              placeholderTextColor={colors.muted}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={20}
              style={styles.input}
              accessibilityLabel="Takip kodu"
              onSubmitEditing={() => void submit()}
            />
          </View>

          {error ? (
            <Notice tone="danger" title="Bulunamadı" message={error} icon="alert-circle-outline" />
          ) : null}

          <PrimaryButton
            label="İhbarı bul"
            icon="search-outline"
            onPress={() => void submit()}
            loading={busy}
            disabled={busy}
          />

          <Text style={styles.hint}>
            Kodu kaybettiysen bu cihazda verdiğin ihbarları İhbarlarım sekmesinde bulabilirsin.
          </Text>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  root: {
    flex: 1,
  },
  content: {
    padding: spacing.screen,
    gap: spacing.lg,
  },
  hero: {
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  icon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  title: {
    ...typography.title,
    color: colors.ink,
  },
  subtitle: {
    ...typography.body,
    color: colors.muted,
  },
  inputWrap: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
  },
  input: {
    minHeight: 56,
    paddingHorizontal: spacing.lg,
    ...typography.subtitle,
    color: colors.ink,
    letterSpacing: 2,
  },
  hint: {
    ...typography.caption,
    color: colors.muted,
    textAlign: 'center',
  },
});
