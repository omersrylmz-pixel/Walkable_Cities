import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';

import { colors, radius } from '@/theme';
import type { WorkflowStatus } from '@/lib/types';

const TILE_SIZE = 256;
const ZOOM = 16;
const TILE_URL = 'https://tile.openstreetmap.org';

export interface MapPoint {
  id: string;
  latitude: number;
  longitude: number;
  status: WorkflowStatus;
}

interface MiniMapProps {
  latitude: number;
  longitude: number;
  points?: MapPoint[];
  height?: number;
  /** Verilirse haritaya dokunarak konum seçilebilir. */
  onPick?: (latitude: number, longitude: number) => void;
  selectedId?: string | null;
  onSelectPoint?: (id: string) => void;
}

function project(latitude: number, longitude: number, zoom = ZOOM) {
  const scale = TILE_SIZE * 2 ** zoom;
  const sin = Math.sin((latitude * Math.PI) / 180);
  const x = ((longitude + 180) / 360) * scale;
  const y = (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale;
  return { x, y };
}

function unproject(x: number, y: number, zoom = ZOOM) {
  const scale = TILE_SIZE * 2 ** zoom;
  const longitude = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const latitude = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return { latitude, longitude };
}

function statusColor(status: WorkflowStatus): string {
  if (status === 'resolved') {
    return colors.success;
  }
  if (status === 'closed' || status === 'duplicate') {
    return colors.muted;
  }
  return colors.warning;
}

/**
 * Hafif, tile tabanlı harita. Ağır native harita bağımlılığı ve API anahtarı
 * gerektirmez; Expo web ve native üzerinde aynı bileşen çalışır.
 */
export function MiniMap({
  latitude,
  longitude,
  points = [],
  height = 260,
  onPick,
  selectedId,
  onSelectPoint,
}: MiniMapProps) {
  const [size, setSize] = useState({ width: 0, height });

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height: measured } = event.nativeEvent.layout;
    setSize({ width: Math.round(width), height: Math.round(measured) });
  };

  const center = useMemo(() => project(latitude, longitude), [latitude, longitude]);

  const tiles = useMemo(() => {
    if (size.width === 0) {
      return [];
    }
    const originX = center.x - size.width / 2;
    const originY = center.y - size.height / 2;
    const minX = Math.floor(originX / TILE_SIZE);
    const maxX = Math.floor((originX + size.width) / TILE_SIZE);
    const minY = Math.floor(originY / TILE_SIZE);
    const maxY = Math.floor((originY + size.height) / TILE_SIZE);
    const maxIndex = 2 ** ZOOM;

    const result: Array<{ key: string; left: number; top: number; x: number; y: number }> = [];
    for (let x = minX; x <= maxX; x += 1) {
      for (let y = minY; y <= maxY; y += 1) {
        if (y < 0 || y >= maxIndex) {
          continue;
        }
        const wrappedX = ((x % maxIndex) + maxIndex) % maxIndex;
        result.push({
          key: `${x}:${y}`,
          left: x * TILE_SIZE - originX,
          top: y * TILE_SIZE - originY,
          x: wrappedX,
          y,
        });
      }
    }
    return result;
  }, [center.x, center.y, size.width, size.height]);

  return (
    <View style={[styles.container, { height }]} onLayout={onLayout}>
      <View style={StyleSheet.absoluteFill}>
        {tiles.map((tile) => (
          <Image
            key={tile.key}
            source={{ uri: `${TILE_URL}/${ZOOM}/${tile.x}/${tile.y}.png` }}
            style={[styles.tile, { left: tile.left, top: tile.top }]}
            accessibilityIgnoresInvertColors
          />
        ))}
      </View>

      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={(event) => {
          if (!onPick || size.width === 0) {
            return;
          }
          const { locationX, locationY } = event.nativeEvent;
          const originX = center.x - size.width / 2;
          const originY = center.y - size.height / 2;
          const picked = unproject(originX + locationX, originY + locationY);
          onPick(picked.latitude, picked.longitude);
        }}
        accessibilityLabel={onPick ? 'Haritadan konum seç' : undefined}
      />

      {points.map((point) => {
        const projected = project(point.latitude, point.longitude);
        const left = projected.x - center.x + size.width / 2;
        const top = projected.y - center.y + size.height / 2;
        if (left < -24 || top < -24 || left > size.width + 24 || top > size.height + 24) {
          return null;
        }
        const active = selectedId === point.id;
        return (
          <Pressable
            key={point.id}
            onPress={() => onSelectPoint?.(point.id)}
            style={[styles.pin, { left: left - 14, top: top - 28, zIndex: active ? 4 : 3 }]}
            accessibilityRole="button"
            accessibilityLabel="İhbar konumu"
          >
            <View
              style={[
                styles.pinBubble,
                { backgroundColor: statusColor(point.status) },
                active && styles.pinBubbleActive,
              ]}
            >
              <Ionicons name="alert" size={14} color={colors.surface} />
            </View>
            <View style={[styles.pinTip, { borderTopColor: statusColor(point.status) }]} />
          </Pressable>
        );
      })}

      <View pointerEvents="none" style={styles.userMarker}>
        <View style={styles.userDot} />
      </View>

      <View pointerEvents="none" style={styles.attribution}>
        <Text style={styles.attributionText}>© OpenStreetMap</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: '#E8EDF3',
    borderWidth: 1,
    borderColor: colors.line,
  },
  tile: {
    position: 'absolute',
    width: TILE_SIZE,
    height: TILE_SIZE,
  },
  pin: {
    position: 'absolute',
    alignItems: 'center',
  },
  pinBubble: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.surface,
  },
  pinBubbleActive: {
    transform: [{ scale: 1.15 }],
  },
  pinTip: {
    width: 0,
    height: 0,
    borderLeftWidth: 5,
    borderRightWidth: 5,
    borderTopWidth: 7,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    marginTop: -1,
  },
  userMarker: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: 20,
    height: 20,
    marginLeft: -10,
    marginTop: -10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#2563EB',
    borderWidth: 3,
    borderColor: colors.surface,
  },
  attribution: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    backgroundColor: 'rgba(255,255,255,0.85)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  attributionText: {
    fontSize: 9,
    color: colors.muted,
  },
});
