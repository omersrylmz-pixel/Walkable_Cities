import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useMemo } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Card, Notice, Screen, SectionHeader } from '@/components/ui';
import { useHistory } from '@/hooks/useHistory';
import { useQueue } from '@/hooks/useQueue';
import { APP_VERSION } from '@/lib/config';
import { clearHistory } from '@/lib/history';
import { clearQueue } from '@/lib/queue';
import { colors, radius, spacing, typography } from '@/theme';

export default function ProfileScreen() {
  const { items } = useHistory();
  const { items: drafts } = useQueue();

  const openCount = useMemo(
    () => items.filter((item) => item.status !== 'resolved').length,
    [items],
  );

  const confirm = useCallback((title: string, message: string, onConfirm: () => void) => {
    if (Platform.OS === 'web') {
      // eslint-disable-next-line no-alert
      if (window.confirm(`${title}\n\n${message}`)) {
        onConfirm();
      }
      return;
    }
    Alert.alert(title, message, [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Sil', style: 'destructive', onPress: onConfirm },
    ]);
  }, []);

  const clearDeviceData = useCallback(() => {
    confirm(
      'Bu cihazdaki verileri temizle',
      'İhbar geçmişin ve gönderilmemiş taslakların silinir. Gönderilmiş ihbarlar belediyede kalır; takip kodunla bulabilirsin.',
      () => {
        void clearHistory();
        void clearQueue();
      },
    );
  }, [confirm]);

  const showPrivacy = useCallback(() => {
    const text =
      'Yaya hesap açmanı istemez. Konumun yalnızca ihbarı doğru ekibe iletmek için kullanılır. ' +
      'Yüzler ve plakalar gizlenir; kamuya açık haritada tam konum gösterilmez. ' +
      'İhbarların varsayılan olarak 2 yıl saklanır.';
    if (Platform.OS === 'web') {
      // eslint-disable-next-line no-alert
      window.alert(text);
    } else {
      Alert.alert('Gizlilik ve KVKK', text);
    }
  }, []);

  const showHelp = useCallback(() => {
    const text =
      'İhbar vermek için Harita sekmesindeki "İhbar et" düğmesine dokun. ' +
      'Dört adımda fotoğraf, konum, kategori ve not ekleyip gönder. ' +
      'Takip kodunla ihbarının hangi aşamada olduğunu görebilirsin.';
    if (Platform.OS === 'web') {
      // eslint-disable-next-line no-alert
      window.alert(text);
    } else {
      Alert.alert('Yardım', text);
    }
  }, []);

  return (
    <Screen edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Profil</Text>

        <Card style={styles.identity}>
          <View style={styles.avatar}>
            <Ionicons name="person" size={26} color={colors.ink} />
          </View>
          <View style={styles.identityBody}>
            <Text style={styles.identityTitle}>Yaya kullanıcısı</Text>
            <Text style={styles.identityText}>
              {items.length === 0
                ? 'Bu cihazda henüz ihbar yok'
                : `Bu cihazda ${items.length} ihbar · ${openCount} açık`}
            </Text>
          </View>
        </Card>

        <Notice
          tone="success"
          icon="shield-checkmark-outline"
          title="Hesap gerekmez"
          message="İhbarların takip koduyla eşleşir. Kodunu kaybetme; bu cihazdaki geçmiş silinse bile ihbarını bulabilirsin."
        />

        <View style={styles.section}>
          <SectionHeader title="İhbarlarım" />
          <View style={styles.group}>
            <Row
              icon="key-outline"
              title="Takip kodu ile bul"
              subtitle="Başka cihazdan verdiğin ihbarı görüntüle"
              onPress={() => router.push('/track')}
            />
            <Row
              icon="cloud-upload-outline"
              title="Taslaklar"
              subtitle={
                drafts.length > 0 ? `${drafts.length} taslak bekliyor` : 'Bekleyen taslak yok'
              }
              onPress={() => router.push('/drafts')}
            />
          </View>
        </View>

        <View style={styles.section}>
          <SectionHeader title="Güven" />
          <View style={styles.group}>
            <Row
              icon="shield-checkmark-outline"
              title="Gizlilik ve KVKK"
              subtitle="Verilerin nasıl korunuyor?"
              onPress={showPrivacy}
            />
            <Row
              icon="help-circle-outline"
              title="Yardım"
              subtitle="İhbar nasıl verilir?"
              onPress={showHelp}
            />
            <Row
              icon="trash-outline"
              title="Bu cihazdaki verileri temizle"
              subtitle="Geçmiş ve taslaklar silinir"
              onPress={clearDeviceData}
              danger
            />
          </View>
        </View>

        <Text style={styles.version}>Yaya {APP_VERSION} · TÜBİTAK 2209-A</Text>
      </ScrollView>
    </Screen>
  );
}

function Row({
  icon,
  title,
  subtitle,
  onPress,
  danger,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  subtitle?: string;
  onPress: () => void;
  danger?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={title}
    >
      <View style={[styles.rowIcon, danger && styles.rowIconDanger]}>
        <Ionicons name={icon} size={19} color={danger ? colors.danger : colors.ink} />
      </View>
      <View style={styles.rowBody}>
        <Text style={[styles.rowTitle, danger && styles.rowTitleDanger]}>{title}</Text>
        {subtitle ? <Text style={styles.rowSubtitle}>{subtitle}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.screen,
    paddingBottom: spacing.xxl,
    gap: spacing.lg,
  },
  title: {
    ...typography.display,
    color: colors.ink,
  },
  identity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identityBody: {
    flex: 1,
    gap: 2,
  },
  identityTitle: {
    ...typography.subtitle,
    color: colors.ink,
  },
  identityText: {
    ...typography.caption,
    color: colors.muted,
  },
  section: {
    gap: spacing.xs,
  },
  group: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    minHeight: 60,
  },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowIconDanger: {
    backgroundColor: colors.dangerSoft,
  },
  rowBody: {
    flex: 1,
    gap: 1,
  },
  rowTitle: {
    ...typography.label,
    color: colors.ink,
  },
  rowTitleDanger: {
    color: colors.danger,
  },
  rowSubtitle: {
    ...typography.caption,
    color: colors.muted,
  },
  version: {
    ...typography.tiny,
    color: colors.muted,
    textAlign: 'center',
    fontWeight: '400',
  },
  pressed: {
    backgroundColor: '#F8FAFC',
  },
});
