import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Badge, Card, EmptyState, Notice, Screen, SectionHeader } from '@/components/ui';
import { getPublicReport } from '@/lib/api';
import { formatDateTime, formatTime } from '@/lib/format';
import { useHistory } from '@/hooks/useHistory';
import {
  statusLabel,
  violationMeta,
  type PublicReport,
} from '@/lib/types';
import { colors, radius, spacing, typography } from '@/theme';

export default function ReportDetailScreen() {
  const params = useLocalSearchParams<{ code?: string }>();
  const code = typeof params.code === 'string' ? params.code : '';
  const { items } = useHistory();
  const [report, setReport] = useState<PublicReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const local = items.find((item) => item.trackingCode === code) ?? null;

  const load = useCallback(async () => {
    if (!code) {
      setError('Takip kodu bulunamadı.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const remote = await getPublicReport(code);
      if (!remote) {
        setError('Bu koda ait ihbar bulunamadı.');
      } else {
        setReport(remote);
      }
    } catch {
      setError('Şu anda bağlanamıyoruz. İnternetini kontrol edip tekrar dene.');
    } finally {
      setLoading(false);
    }
  }, [code]);

  useEffect(() => {
    void load();
  }, [load]);

  const share = useCallback(async () => {
    const message = `Yaya ihbar takip kodum: ${code}. Durumu yaya uygulamasından bu kodla görebilirsin.`;
    if (Platform.OS === 'web') {
      // eslint-disable-next-line no-alert
      window.alert(message);
      return;
    }
    await Share.share({ message });
  }, [code]);

  if (loading) {
    return (
      <Screen edges={['bottom']} style={styles.center}>
        <ActivityIndicator color={colors.ink} />
        <Text style={styles.loadingText}>İhbarın durumu getiriliyor…</Text>
      </Screen>
    );
  }

  if (error || !report) {
    return (
      <Screen edges={['bottom']}>
        <EmptyState
          icon="cloud-offline-outline"
          title="İhbar görüntülenemedi"
          message={error ?? 'Bilinmeyen bir sorun oluştu.'}
          actionLabel="Tekrar dene"
          onAction={() => void load()}
        />
      </Screen>
    );
  }

  const meta = violationMeta(report.violationType);
  const isResolved = report.status === 'resolved';

  return (
    <Screen edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Card style={styles.hero}>
          <View style={styles.heroTop}>
            <View
              style={[
                styles.heroIcon,
                { backgroundColor: isResolved ? colors.successSoft : colors.accentSoft },
              ]}
            >
              <Ionicons
                name={isResolved ? 'checkmark-circle' : 'time-outline'}
                size={26}
                color={isResolved ? colors.success : '#92400E'}
              />
            </View>
            <View style={styles.heroBody}>
              <Text style={styles.heroTitle}>{report.violationLabel ?? meta.label}</Text>
              <Text style={styles.heroMeta}>
                {report.areaLabel ? `${report.areaLabel} · ` : ''}
                {formatDateTime(report.createdAt)}
              </Text>
            </View>
            <Badge
              label={report.statusLabel}
              tone={isResolved ? 'success' : 'warning'}
            />
          </View>

          <Pressable
            onPress={() => void share()}
            style={({ pressed }) => [styles.codeRow, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Takip kodunu paylaş"
          >
            <View>
              <Text style={styles.codeLabel}>Takip kodu</Text>
              <Text style={styles.code}>{report.trackingCode}</Text>
            </View>
            <View style={styles.shareButton}>
              <Ionicons name="share-outline" size={18} color={colors.ink} />
            </View>
          </Pressable>
        </Card>

        {local?.description ? (
          <Card style={styles.descriptionCard}>
            <Text style={styles.descriptionLabel}>Notun</Text>
            <Text style={styles.descriptionText}>{local.description}</Text>
          </Card>
        ) : null}

        {isResolved ? (
          <Notice
            tone="success"
            icon="checkmark-done-outline"
            title="Bu ihbar çözüldü"
            message={
              report.resolution?.note ??
              'Saha ekibi sorunu giderdi. Katkın için teşekkürler.'
            }
          />
        ) : report.status === 'closed' ? (
          <Notice
            tone="danger"
            icon="close-circle-outline"
            title="İhbar kapatıldı"
            message="Bu kayıt için işlem yapılamadı. Ayrıntı için belediyeye danışabilirsin."
          />
        ) : null}

        <View style={styles.section}>
          <SectionHeader title="Süreç" />
          <Card style={styles.timelineCard}>
            {report.timeline.map((event, index) => {
              const isLast = index === report.timeline.length - 1;
              return (
                <View key={`${event.status}-${event.at}`} style={styles.timelineRow}>
                  <View style={styles.timelineRail}>
                    <View
                      style={[
                        styles.timelineDot,
                        isLast ? styles.timelineDotActive : styles.timelineDotDone,
                      ]}
                    />
                    {!isLast ? <View style={styles.timelineLine} /> : null}
                  </View>
                  <View style={styles.timelineBody}>
                    <Text style={[styles.timelineTitle, isLast && styles.timelineTitleActive]}>
                      {event.label || statusLabel(event.status)}
                    </Text>
                    {event.note ? <Text style={styles.timelineNote}>{event.note}</Text> : null}
                    <Text style={styles.timelineTime}>
                      {formatDateTime(event.at)} · {formatTime(event.at)}
                    </Text>
                  </View>
                </View>
              );
            })}
          </Card>
        </View>

        <Card style={styles.helpCard}>
          <Ionicons name="information-circle-outline" size={20} color={colors.muted} />
          <Text style={styles.helpText}>
            İhbarın durumu değiştiğinde bu ekranı yenileyerek güncel bilgiyi görebilirsin.
          </Text>
        </Card>

        <Pressable
          onPress={() => void load()}
          style={({ pressed }) => [styles.refresh, pressed && styles.pressed]}
          accessibilityRole="button"
          accessibilityLabel="Durumu yenile"
        >
          <Ionicons name="refresh-outline" size={18} color={colors.ink} />
          <Text style={styles.refreshText}>Durumu yenile</Text>
        </Pressable>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  loadingText: {
    ...typography.caption,
    color: colors.muted,
  },
  content: {
    padding: spacing.screen,
    paddingBottom: spacing.xxl,
    gap: spacing.lg,
  },
  hero: {
    gap: spacing.lg,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  heroIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBody: {
    flex: 1,
    gap: 2,
  },
  heroTitle: {
    ...typography.subtitle,
    color: colors.ink,
  },
  heroMeta: {
    ...typography.caption,
    color: colors.muted,
  },
  codeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.bg,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  codeLabel: {
    ...typography.tiny,
    color: colors.muted,
  },
  code: {
    ...typography.title,
    color: colors.ink,
    letterSpacing: 1.5,
  },
  shareButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.line,
  },
  descriptionCard: {
    gap: spacing.xs,
  },
  descriptionLabel: {
    ...typography.tiny,
    color: colors.muted,
  },
  descriptionText: {
    ...typography.body,
    color: colors.ink,
  },
  section: {
    gap: spacing.xs,
  },
  timelineCard: {
    gap: 0,
  },
  timelineRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  timelineRail: {
    width: 16,
    alignItems: 'center',
  },
  timelineDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginTop: 4,
  },
  timelineDotDone: {
    backgroundColor: colors.success,
  },
  timelineDotActive: {
    backgroundColor: colors.accent,
    borderWidth: 3,
    borderColor: colors.accentSoft,
  },
  timelineLine: {
    flex: 1,
    width: 2,
    backgroundColor: colors.line,
    marginVertical: 2,
  },
  timelineBody: {
    flex: 1,
    paddingBottom: spacing.lg,
    gap: 2,
  },
  timelineTitle: {
    ...typography.label,
    color: colors.muted,
  },
  timelineTitleActive: {
    color: colors.ink,
  },
  timelineNote: {
    ...typography.caption,
    color: colors.muted,
  },
  timelineTime: {
    ...typography.tiny,
    color: colors.muted,
    fontWeight: '400',
  },
  helpCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    padding: spacing.md,
  },
  helpText: {
    ...typography.caption,
    color: colors.muted,
    flex: 1,
  },
  refresh: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  refreshText: {
    ...typography.label,
    color: colors.ink,
  },
  pressed: {
    opacity: 0.85,
  },
});
