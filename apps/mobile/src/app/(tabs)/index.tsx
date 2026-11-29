import { Ionicons } from '@expo/vector-icons';
import NetInfo from '@react-native-community/netinfo';
import * as Location from 'expo-location';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { MiniMap, type MapPoint } from '@/components/MiniMap';
import {
  Badge,
  Card,
  Chip,
  EmptyState,
  Notice,
  PrimaryButton,
  Screen,
  SectionHeader,
} from '@/components/ui';
import { getNearbyReports } from '@/lib/api';
import { acquireFix, LocationError, requestLocationAccess } from '@/lib/location';
import { isOpenStatus, statusLabel, type NearbyReport } from '@/lib/types';
import { colors, radius, spacing, typography } from '@/theme';

type Filter = 'all' | 'open' | 'resolved';

const FILTERS: Array<{ key: Filter; label: string }> = [
  { key: 'all', label: 'Tümü' },
  { key: 'open', label: 'Açık' },
  { key: 'resolved', label: 'Çözülen' },
];

interface Fix {
  latitude: number;
  longitude: number;
  accuracyM: number;
}

export default function MapScreen() {
  const [fix, setFix] = useState<Fix | null>(null);
  const [locating, setLocating] = useState(true);
  const [denied, setDenied] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [areaLabel, setAreaLabel] = useState<string | null>(null);
  const [items, setItems] = useState<NearbyReport[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);

  const loadFix = useCallback(async () => {
    setLocating(true);
    setLocationError(null);
    try {
      const granted = await requestLocationAccess();
      if (!granted) {
        setDenied(true);
        setLocating(false);
        return;
      }
      setDenied(false);
      const next = await acquireFix({ attempts: 3, timeoutMs: 7000 });
      setFix({ latitude: next.latitude, longitude: next.longitude, accuracyM: next.accuracyM });

      try {
        const [place] = await Location.reverseGeocodeAsync({
          latitude: next.latitude,
          longitude: next.longitude,
        });
        const label = [place?.district, place?.city].filter(Boolean).join(', ');
        setAreaLabel(label.length > 0 ? label : null);
      } catch {
        setAreaLabel(null);
      }
    } catch (error) {
      setLocationError(
        error instanceof LocationError ? error.message : 'Konum alınamadı. Açık alanda tekrar dene.',
      );
    } finally {
      setLocating(false);
    }
  }, []);

  useEffect(() => {
    void loadFix();
  }, [loadFix]);

  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      setOffline(state.isConnected === false);
    });
    return unsubscribe;
  }, []);

  const fetchNearby = useCallback(
    async (quiet = false) => {
      if (!fix) {
        return;
      }
      if (!quiet) {
        setLoadingItems(true);
      }
      try {
        const next = await getNearbyReports({
          latitude: fix.latitude,
          longitude: fix.longitude,
          filter,
          radiusM: 400,
        });
        setItems(next);
      } catch {
        // Çevrimdışıysa mevcut liste korunur.
      } finally {
        setLoadingItems(false);
      }
    },
    [filter, fix],
  );

  useEffect(() => {
    void fetchNearby();
  }, [fetchNearby]);

  // Başka sekmeden dönünce haritayı tazele.
  useFocusEffect(
    useCallback(() => {
      void fetchNearby(true);
    }, [fetchNearby]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([loadFix(), fetchNearby(true)]);
    setRefreshing(false);
  }, [fetchNearby, loadFix]);

  const points = useMemo<MapPoint[]>(
    () =>
      items.map((item) => ({
        id: item.id,
        latitude: item.location.latitude,
        longitude: item.location.longitude,
        status: item.status,
      })),
    [items],
  );

  const selected = items.find((item) => item.id === selectedId) ?? null;
  const openCount = items.filter((item) => isOpenStatus(item.status)).length;

  return (
    <Screen edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} />
        }
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.brand}>Yaya</Text>
            <Text style={styles.tagline}>Sokakta gördüğünü bildir</Text>
          </View>
          <View style={styles.locationChip}>
            <Ionicons name="location" size={14} color={colors.ink} />
            <Text style={styles.locationText} numberOfLines={1}>
              {locating ? 'Konum bulunuyor…' : areaLabel ?? 'Konumun'}
            </Text>
          </View>
        </View>

        {offline ? (
          <Notice
            title="İnternet yok"
            message="Taslaklar bekliyor; bağlantı gelince otomatik gönderilecek."
            icon="cloud-offline-outline"
          />
        ) : null}

        {denied ? (
          <View style={styles.mapPlaceholder}>
            <EmptyState
              icon="location-outline"
              title="Konumunu bilmiyoruz"
              message="Yakınındaki ihbarları ve doğru ekibi gösterebilmemiz için konumuna ihtiyacımız var."
              actionLabel="Konumumu kullan"
              onAction={() => void loadFix()}
            />
          </View>
        ) : fix ? (
          <View style={styles.mapWrap}>
            <MiniMap
              latitude={fix.latitude}
              longitude={fix.longitude}
              points={points}
              height={300}
              selectedId={selectedId}
              onSelectPoint={(id) => setSelectedId((current) => (current === id ? null : id))}
            />
            <View style={styles.mapBadge}>
              <Ionicons
                name={fix.accuracyM <= 50 ? 'checkmark-circle' : 'alert-circle'}
                size={14}
                color={fix.accuracyM <= 50 ? colors.success : colors.warning}
              />
              <Text style={styles.mapBadgeText}>
                {fix.accuracyM <= 50 ? 'Konumun iyi' : 'Konumun zayıf'}
              </Text>
            </View>
            {locating ? (
              <View style={styles.mapLoading}>
                <ActivityIndicator color={colors.ink} />
              </View>
            ) : null}
          </View>
        ) : (
          <View style={styles.mapPlaceholder}>
            {locating ? (
              <View style={styles.locating}>
                <ActivityIndicator color={colors.ink} />
                <Text style={styles.locatingText}>Konumun bulunuyor…</Text>
              </View>
            ) : (
              <EmptyState
                icon="navigate-outline"
                title="Konum alınamadı"
                message={locationError ?? 'Açık alana çıkıp tekrar deneyebilirsin.'}
                actionLabel="Tekrar dene"
                onAction={() => void loadFix()}
              />
            )}
          </View>
        )}

        {selected ? (
          <Card style={styles.selectedCard}>
            <View style={styles.selectedHeader}>
              <Badge
                label={selected.statusLabel}
                tone={selected.status === 'resolved' ? 'success' : 'warning'}
              />
              <Text style={styles.distance}>{selected.distanceBucket}</Text>
            </View>
            <Text style={styles.selectedTitle}>{selected.violationLabel}</Text>
            <Text style={styles.selectedMeta}>
              {selected.statusLabel} · {formatRelative(selected.createdAt)}
            </Text>
          </Card>
        ) : null}

        <View style={styles.sheet}>
          <SectionHeader
            title={
              loadingItems && items.length === 0
                ? 'Yakındaki ihbarlar'
                : `Yakınında ${openCount} açık ihbar`
            }
          />
          <View style={styles.filters}>
            {FILTERS.map((entry) => (
              <Chip
                key={entry.key}
                label={entry.label}
                selected={filter === entry.key}
                onPress={() => {
                  setFilter(entry.key);
                  setSelectedId(null);
                }}
              />
            ))}
          </View>

          {loadingItems && items.length === 0 ? (
            <View style={styles.listLoading}>
              <ActivityIndicator color={colors.muted} />
            </View>
          ) : items.length === 0 ? (
            <EmptyState
              icon="sparkles-outline"
              title="Yakında kayıt yok"
              message="İlk ihbarı sen vererek bu sokağın daha güvenli olmasına yardımcı ol."
              actionLabel="İhbar et"
              onAction={() => router.push('/report')}
            />
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.cardRow}
            >
              {items.slice(0, 12).map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() => setSelectedId(item.id)}
                  style={({ pressed }) => [
                    styles.nearbyCard,
                    selectedId === item.id && styles.nearbyCardActive,
                    pressed && styles.pressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`${item.violationLabel}, ${item.statusLabel}`}
                >
                  <View style={styles.nearbyTop}>
                    <Ionicons
                      name={item.status === 'resolved' ? 'checkmark-circle' : 'alert-circle'}
                      size={18}
                      color={item.status === 'resolved' ? colors.success : colors.warning}
                    />
                    <Text style={styles.nearbyDistance}>{item.distanceBucket}</Text>
                  </View>
                  <Text style={styles.nearbyTitle} numberOfLines={2}>
                    {item.violationLabel}
                  </Text>
                  <Text style={styles.nearbyMeta}>{statusLabel(item.status)}</Text>
                </Pressable>
              ))}
            </ScrollView>
          )}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <PrimaryButton
          label="İhbar et"
          icon="camera-outline"
          onPress={() => router.push('/report')}
        />
      </View>
    </Screen>
  );
}

function formatRelative(iso: string): string {
  const diffMs = Date.now() - Date.parse(iso);
  const minutes = Math.round(diffMs / 60000);
  if (minutes < 60) {
    return minutes <= 1 ? 'az önce' : `${minutes} dk önce`;
  }
  const hours = Math.round(minutes / 60);
  if (hours < 24) {
    return `${hours} saat önce`;
  }
  const days = Math.round(hours / 24);
  return days === 1 ? 'dün' : `${days} gün önce`;
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.screen,
    paddingBottom: spacing.xl,
    gap: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  brand: {
    ...typography.display,
    color: colors.ink,
    letterSpacing: -0.5,
  },
  tagline: {
    ...typography.caption,
    color: colors.muted,
  },
  locationChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    maxWidth: 190,
  },
  locationText: {
    ...typography.caption,
    color: colors.ink,
    flexShrink: 1,
  },
  mapWrap: {
    borderRadius: radius.lg,
  },
  mapPlaceholder: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    minHeight: 280,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.line,
  },
  mapBadge: {
    position: 'absolute',
    left: spacing.md,
    bottom: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.94)',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  mapBadgeText: {
    ...typography.tiny,
    color: colors.ink,
  },
  mapLoading: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(246,247,249,0.55)',
  },
  locating: {
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.xl,
  },
  locatingText: {
    ...typography.caption,
    color: colors.muted,
  },
  selectedCard: {
    paddingVertical: spacing.md,
    gap: spacing.xs,
  },
  selectedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  distance: {
    ...typography.tiny,
    color: colors.muted,
  },
  selectedTitle: {
    ...typography.subtitle,
    color: colors.ink,
  },
  selectedMeta: {
    ...typography.caption,
    color: colors.muted,
  },
  sheet: {
    gap: spacing.md,
  },
  filters: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  listLoading: {
    paddingVertical: spacing.xl,
    alignItems: 'center',
  },
  cardRow: {
    gap: spacing.md,
    paddingRight: spacing.screen,
  },
  nearbyCard: {
    width: 170,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.md,
    gap: spacing.sm,
  },
  nearbyCardActive: {
    borderColor: colors.ink,
    borderWidth: 2,
  },
  nearbyTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  nearbyDistance: {
    ...typography.tiny,
    color: colors.muted,
  },
  nearbyTitle: {
    ...typography.label,
    color: colors.ink,
  },
  nearbyMeta: {
    ...typography.caption,
    color: colors.muted,
  },
  footer: {
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    backgroundColor: colors.bg,
  },
  pressed: {
    opacity: 0.85,
  },
});
