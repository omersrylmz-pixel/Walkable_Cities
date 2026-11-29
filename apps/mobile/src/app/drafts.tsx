import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, Platform, StyleSheet, Text, View } from 'react-native';

import { Badge, EmptyState, Notice, PrimaryButton, Screen, SecondaryButton } from '@/components/ui';
import { useQueue } from '@/hooks/useQueue';
import { formatDateTime } from '@/lib/format';
import {
  flushQueue,
  removeItem,
  retryFailedItems,
  retryItem,
  summarizeQueue,
} from '@/lib/queue';
import { violationMeta, type QueueItem } from '@/lib/types';
import { colors, radius, spacing, typography } from '@/theme';

const STATUS_LABEL = {
  pending: 'Bekliyor',
  uploading: 'Gönderiliyor',
  failed: 'Gönderilemedi',
} as const;

export default function DraftsScreen() {
  const { items, loading } = useQueue();
  const [flushing, setFlushing] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const stats = useMemo(() => summarizeQueue(items), [items]);
  const autoFlushStarted = useRef(false);

  const sendAll = useCallback(async () => {
    if (flushing) {
      return;
    }
    setFlushing(true);
    setSummary(null);
    try {
      const result = await flushQueue();
      if (result.uploaded > 0) {
        setSummary(
          `${result.uploaded} taslak gönderildi. İhbarlarım sekmesinden takip edebilirsin.`,
        );
      } else if (result.pending > 0) {
        setSummary('Bağlantı gelince otomatik gönderilecek.');
      } else if (result.failed > 0) {
        setSummary('Bazı taslaklar gönderilemedi. Tekrar deneyebilirsin.');
      }
    } finally {
      setFlushing(false);
    }
  }, [flushing]);

  useEffect(() => {
    if (loading || autoFlushStarted.current) {
      return;
    }
    autoFlushStarted.current = true;
    if (stats.pending > 0) {
      void sendAll();
    }
  }, [loading, sendAll, stats.pending]);

  const retryAllFailed = useCallback(async () => {
    const count = await retryFailedItems();
    if (count > 0) {
      await sendAll();
    }
  }, [sendAll]);

  const confirmDelete = useCallback((item: QueueItem) => {
    const remove = (): void => {
      void removeItem(item.clientReportId);
    };

    if (Platform.OS === 'web') {
      // eslint-disable-next-line no-alert
      if (window.confirm('Taslak ve görseli cihazdan silinsin mi?')) {
        remove();
      }
      return;
    }

    Alert.alert('Taslağı sil', 'Bu kayıt ve görseli cihazdan kalıcı olarak silinsin mi?', [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Sil', style: 'destructive', onPress: remove },
    ]);
  }, []);

  return (
    <Screen edges={['bottom']} style={styles.root}>
      <FlatList
        data={items}
        keyExtractor={(item) => item.clientReportId}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text style={styles.title}>Taslaklar</Text>
            <Text style={styles.subtitle}>
              İnternet gelince otomatik gönderilir. Gönderilen ihbarlar İhbarlarım sekmesine düşer.
            </Text>

            {stats.total > 0 ? (
              <Text style={styles.count}>
                {stats.pending > 0 ? `${stats.pending} taslak bekliyor` : 'Bekleyen taslak yok'}
                {stats.failed > 0 ? ` · ${stats.failed} gönderilemedi` : ''}
              </Text>
            ) : null}

            {summary ? <Notice tone="success" title={summary} /> : null}
          </View>
        }
        ListEmptyComponent={
          loading ? undefined : (
            <EmptyState
              icon="cloud-done-outline"
              title="Taslak yok"
              message="Çevrimdışıyken oluşturduğun ihbarlar burada birikir; bağlantı gelince kendiliğinden gönderilir."
            />
          )
        }
        renderItem={({ item }) => {
          const meta = violationMeta(item.violationType);
          return (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={styles.tile}>
                  <View style={styles.tileCircle}>
                    <Ionicons name={meta.icon} size={18} color={colors.ink} />
                  </View>
                  <Text style={styles.tileLabel}>{meta.label}</Text>
                </View>
                <Badge
                  label={STATUS_LABEL[item.status]}
                  tone={
                    item.status === 'failed'
                      ? 'danger'
                      : item.status === 'uploading'
                        ? 'accent'
                        : 'neutral'
                  }
                />
              </View>

              <Text style={styles.date}>{formatDateTime(item.capturedAt)}</Text>

              {item.description ? <Text style={styles.description}>{item.description}</Text> : null}

              {item.status === 'failed' && item.lastError ? (
                <Text style={styles.error} numberOfLines={3}>
                  {item.lastError}
                </Text>
              ) : null}

              <View style={styles.actions}>
                {item.status !== 'uploading' ? (
                  <SecondaryButton
                    label="Tekrar dene"
                    onPress={() => {
                      void retryItem(item.clientReportId).then(() => void sendAll());
                    }}
                    style={styles.actionButton}
                  />
                ) : null}
                <SecondaryButton
                  label="Sil"
                  onPress={() => confirmDelete(item)}
                  style={styles.actionButton}
                />
              </View>
            </View>
          );
        }}
        ListFooterComponent={
          items.length > 0 ? (
            <View style={styles.footer}>
              {stats.failed > 0 ? (
                <SecondaryButton
                  label={`Hatalıları tekrar dene (${stats.failed})`}
                  onPress={() => void retryAllFailed()}
                  disabled={flushing}
                />
              ) : null}
              <PrimaryButton
                label={flushing ? 'Gönderiliyor…' : 'Tümünü gönder'}
                onPress={() => void sendAll()}
                disabled={flushing || stats.total === 0}
                loading={flushing}
              />
            </View>
          ) : undefined
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: {
    backgroundColor: colors.bg,
  },
  list: {
    padding: spacing.screen,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  header: {
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  title: {
    ...typography.display,
    color: colors.ink,
  },
  subtitle: {
    ...typography.body,
    color: colors.muted,
  },
  count: {
    ...typography.label,
    color: colors.ink,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  tile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexShrink: 1,
  },
  tileIcon: {
    color: colors.accent,
    fontSize: 24,
  },
  tileCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileLabel: {
    ...typography.subtitle,
    color: colors.ink,
    flexShrink: 1,
  },
  date: {
    ...typography.caption,
    color: colors.muted,
  },
  description: {
    ...typography.body,
    color: colors.ink,
  },
  error: {
    ...typography.caption,
    color: colors.danger,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  actionButton: {
    minHeight: 44,
    flex: 1,
  },
  footer: {
    gap: spacing.md,
    marginTop: spacing.md,
  },
});
