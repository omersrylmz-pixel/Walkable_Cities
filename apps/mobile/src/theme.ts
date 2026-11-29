import { Platform, type TextStyle, type ViewStyle } from 'react-native';

/**
 * Yaya tasarım tokenları — "sakin güven, sokak netliği".
 * Renk ve boşluk değerleri docs/PRODUCT_SPEC.md §9 ile aynıdır.
 */
export const colors = {
  bg: '#F6F7F9',
  surface: '#FFFFFF',
  ink: '#0F172A',
  muted: '#64748B',
  line: '#E2E8F0',
  primary: '#0F172A',
  accent: '#F5B301',
  accentSoft: '#FEF3C7',
  success: '#16A34A',
  successSoft: '#DCFCE7',
  warning: '#D97706',
  warningSoft: '#FEF3C7',
  danger: '#DC2626',
  dangerSoft: '#FEE2E2',
  camera: '#070B12',
  overlay: 'rgba(7, 11, 18, 0.55)',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  screen: 20,
} as const;

export const radius = {
  sm: 10,
  md: 16,
  lg: 20,
  xl: 28,
  pill: 999,
} as const;

export const typography = {
  display: { fontSize: 28, lineHeight: 34, fontWeight: '700' } satisfies TextStyle,
  title: { fontSize: 22, lineHeight: 28, fontWeight: '700' } satisfies TextStyle,
  subtitle: { fontSize: 18, lineHeight: 24, fontWeight: '700' } satisfies TextStyle,
  body: { fontSize: 16, lineHeight: 24, fontWeight: '400' } satisfies TextStyle,
  label: { fontSize: 14, lineHeight: 20, fontWeight: '600' } satisfies TextStyle,
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '500' } satisfies TextStyle,
  tiny: { fontSize: 12, lineHeight: 16, fontWeight: '600' } satisfies TextStyle,
} as const;

export const shadow: ViewStyle = (
  Platform.OS === 'ios'
    ? {
        shadowColor: '#0F172A',
        shadowOpacity: 0.08,
        shadowRadius: 24,
        shadowOffset: { width: 0, height: 8 },
      }
    : Platform.OS === 'android'
      ? { elevation: 3 }
      : { boxShadow: '0 8px 24px rgba(15, 23, 42, 0.08)' }
) as ViewStyle;

export const touchTarget = 44;
