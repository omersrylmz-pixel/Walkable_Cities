import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Badge, Chip, EmptyState, Screen, SecondaryButton } from '@/components/ui';
import { useHistory } from '@/hooks/useHistory';
import { useQueue } from '@/hooks/useQueue';
import { formatDate } from '@/lib/format';
import {
  isOpenStatus,
  violationMeta,
  type LocalReport,
} from '@/lib/types';
import { colors, radius, spacing, typography } from '@/theme';

type Filter = 'all' | 'open' | 'resolved';

const FILTERS: Array<{ key: Filter; label: string }> = [
  { key: 'all', label: 'Tümü' },
  { key: 'open', label: 'Açık' },
  { key: 'resolved', label: 'Çözüldü' },
];

function statusTone(status: string): 'success' | 'warning' | 'neutral' {
  if (status === 'resolved') {
    return 'success';
  }
  if (status === 'closed' || status === 'duplicate') {
    return 'neutral';
  }
  return 'warning';
}

export default function ReportsScreen() {
  const { items, loading, refreshing, refresh } = useHistory();
  const { items: drafts } = useQueue();
  const [filter, setFilter] = useState<Filter>('all');

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );

  const filtered = useMemo(() => {
    if (filter === 'open') {
      return items.filter((item) => isOpenStatus(item.status));
    }
    if (filter === 'resolved') {
      return items.filter((item) => item.status === 'resolved');
    }
    return items;
  }, [filter, items]);

  const openCount = items.filter((item) => isOpenStatus(item.status)).length;
  const resolvedCount = items.filter((item) => item.status === 'resolved').length;

  return (
    <Screen edges={['top']}>
      <FlatList
        data={filtered}
        keyExtractor={(item) => item.reportId}
        contentContainerStyle={styles.list}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />
        }
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <View>
                <Text style={styles.title}>İhbarlarım</Text>
                <Text style={styles.subtitle}>
                  {openCount > 0
                    ? `${openCount} açık · ${resolvedCount} çözüldü`
                    : 'Sokak için verdiğin katkılar'}
                </Text>
              </View>
              <Pressable
                onPress={() => router.push('/track')}
                accessibilityRole="button"
                accessibilityLabel="Takip kodu ile ihbar bul"
                style={styles.trackButton}
              >
                <Ionicons name="search-outline" size={18} color={colors.ink} />
              </Pressable>
            </View>

            <View style={styles.filters}>
              {FILTERS.map((entry) => (
                <Chip
                  key={entry.key}
                  label={entry.label}
                  selected={filter === entry.key}
                  onPress={() => setFilter(entry.key)}
                />
              ))}
            </View>

            {drafts.length > 0 ? (
              <Pressable
                onPress={() => router.push('/drafts')}
                style={({ pressed }) => [styles.draftBanner, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel={`${drafts.length} taslak bekliyor`}
              >
                <Ionicons name="cloud-upload-outline" size={20} color={colors.ink} />
                <View style={styles.draftBody}>
                  <Text style={styles.draftTitle}>{drafts.length} taslak bekliyor</Text>
                  <Text style={styles.draftText}>İnternet gelince otomatik gönderilecek.</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.muted} />
              </Pressable>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          loading ? undefined : (
            <EmptyState
              icon="document-text-outline"
              title={filter === 'all' ? 'Henüz ihbarın yok' : 'Bu listede kayıt yok'}
              message={
                filter === 'all'
                  ? 'Sokakta gördüğün bir ihlali fotoğrafla bildir; buradan takip et.'
                  : 'Farklı bir filtre seçebilir veya yeni bir ihbar verebilirsin.'
              }
              actionLabel={filter === 'all' ? 'İhbar et' : undefined}
              onAction={filter === 'all' ? () => router.push('/report') : undefined}
            />
          )
        }
        renderItem={({ item }) => <ReportRow item={item} />}
        ListFooterComponent={
          items.length > 0 ? (
            <View style={styles.footer}>
              <SecondaryButton
                label="Takip kodu ile ihbar bul"
                icon="key-outline"
                onPress={() => router.push('/track')}
              />
            </View>
          ) : undefined
        }
      />
    </Screen>
  );
}

function ReportRow({ item }: { item: LocalReport }) {
  const meta = violationMeta(item.violationType);
  return (
    <Pressable
      onPress={() => router.push(`/report-detail?code=${encodeURIComponent(item.trackingCode)}`)}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`${meta.label}, ${item.statusLabel}`}
    >
      <View style={styles.cardTop}>
        <View style={styles.tileCircle}>
          <Ionicons name={meta.icon} size={20} color={colors.ink} />
        </View>
        <View style={styles.cardBody}>
          <Text style={styles.cardTitle} numberOfLines={1}>
            {meta.label}
          </Text>
          <Text style={styles.cardMeta} numberOfLines={1}>
            {item.areaLabel ? `${item.areaLabel} · ` : ''}
            {formatDate(item.createdAt)}
          </Text>
        </View>
        <Badge label={item.statusLabel} tone={statusTone(item.status)} />
      </View>

      <View style={styles.cardBottom}>
        <Text style={styles.code}>{item.trackingCode}</Text>
        <Ionicons name="chevron-forward" size={16} color={colors.muted} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: {
    padding: spacing.screen,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  header: {
    gap: spacing.md,
    marginBottom: spacing.xs,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  title: {
    ...typography.display,
    color: colors.ink,
  },
  subtitle: {
    ...typography.body,
    color: colors.muted,
  },
  trackButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filters: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  draftBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.accentSoft,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  draftBody: {
    flex: 1,
  },
  draftTitle: {
    ...typography.label,
    color: colors.ink,
  },
  draftText: {
    ...typography.caption,
    color: colors.muted,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.lg,
    gap: spacing.md,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  tileCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: {
    flex: 1,
    gap: 2,
  },
  cardTitle: {
    ...typography.label,
    fontSize: 16,
    color: colors.ink,
  },
  cardMeta: {
    ...typography.caption,
    color: colors.muted,
  },
  cardBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: spacing.sm,
  },
  code: {
    ...typography.tiny,
    color: colors.muted,
    letterSpacing: 0.5,
  },
  footer: {
    marginTop: spacing.md,
  },
  pressed: {
    opacity: 0.85,
  },
});
