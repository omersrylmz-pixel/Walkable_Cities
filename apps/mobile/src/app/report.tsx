import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Clipboard from 'expo-clipboard';
import * as Crypto from 'expo-crypto';
import * as Haptics from 'expo-haptics';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MiniMap } from '@/components/MiniMap';
import { Badge, Card, Notice, PrimaryButton, Screen, SecondaryButton } from '@/components/ui';
import { measureClockDriftSeconds } from '@/lib/api';
import {
  CLOCK_DRIFT_WARN_SECONDS,
  HARD_GPS_ACCURACY_M,
  TARGET_GPS_ACCURACY_M,
} from '@/lib/config';
import { formatAccuracy } from '@/lib/format';
import { acquireFix, LocationError, requestLocationAccess } from '@/lib/location';
import { prepareImage } from '@/lib/media';
import { enqueue, flushQueue, loadQueue } from '@/lib/queue';
import {
  VIOLATION_TYPES,
  violationMeta,
  type GeoFix,
  type QueueItem,
  type ViolationType,
} from '@/lib/types';
import { colors, radius, shadow, spacing, typography } from '@/theme';

type Step = 'photo' | 'location' | 'category' | 'details' | 'success';

const STEP_ORDER: Step[] = ['photo', 'location', 'category', 'details'];
const STEP_LABELS = ['Fotoğraf', 'Konum', 'Kategori', 'Detay'];

const DEFAULT_CENTER = { latitude: 41.0082, longitude: 28.9784 };

type SendResult =
  | { kind: 'sent'; trackingCode: string }
  | { kind: 'queued' }
  | { kind: 'failed'; message: string | null };

interface CapturedPhoto {
  uri: string;
  width: number;
  height: number;
}

export default function ReportScreen() {
  const insets = useSafeAreaInsets();
  const cameraRef = useRef<CameraView | null>(null);
  const [permission, requestPermission] = useCameraPermissions();

  const [step, setStep] = useState<Step>('photo');
  const [photo, setPhoto] = useState<CapturedPhoto | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [torch, setTorch] = useState(false);

  const [fix, setFix] = useState<GeoFix | null>(null);
  const [manualPin, setManualPin] = useState(false);
  const [addressText, setAddressText] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  const [violationType, setViolationType] = useState<ViolationType>('kaldirim_isgali');
  const [description, setDescription] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SendResult | null>(null);
  const [copied, setCopied] = useState(false);

  const driftRef = useRef<number | null>(null);

  useEffect(() => {
    void measureClockDriftSeconds().then((value) => {
      driftRef.current = value;
    });
  }, []);

  const resolveAddress = useCallback(async (next: GeoFix) => {
    if (Platform.OS === 'web') {
      setAddressText(null);
      return;
    }
    try {
      const [place] = await Location.reverseGeocodeAsync({
        latitude: next.latitude,
        longitude: next.longitude,
      });
      if (!place) {
        setAddressText(null);
        return;
      }
      const parts = [
        place.street ?? place.name,
        place.district ?? place.subregion,
        place.city ?? place.region,
      ].filter((part): part is string => Boolean(part && part.trim().length > 0));
      setAddressText(parts.length > 0 ? parts.join(', ') : null);
    } catch {
      setAddressText(null);
    }
  }, []);

  const loadFix = useCallback(async () => {
    setLocating(true);
    setLocationError(null);
    try {
      const granted = await requestLocationAccess();
      if (!granted) {
        setLocationError('Konum izni verilmedi. Haritaya dokunarak konumu elle seçebilirsin.');
        return;
      }
      const next = await acquireFix({ targetAccuracyM: TARGET_GPS_ACCURACY_M });
      setFix(next);
      setManualPin(false);
      void resolveAddress(next);
    } catch (error) {
      setLocationError(
        error instanceof LocationError
          ? error.message
          : 'Konum alınamadı. Haritaya dokunarak elle seçebilirsin.',
      );
    } finally {
      setLocating(false);
    }
  }, [resolveAddress]);

  // Konum adımına ilk gelindiğinde GPS'i bir kez çöz.
  useEffect(() => {
    if (step === 'location' && !fix && !locating && !locationError) {
      void loadFix();
    }
  }, [step, fix, locating, locationError, loadFix]);

  const capture = useCallback(async () => {
    if (capturing || !cameraRef.current) {
      return;
    }
    setCapturing(true);
    setError(null);
    try {
      const shot = await cameraRef.current.takePictureAsync({
        quality: 0.9,
        skipProcessing: false,
      });
      if (!shot) {
        throw new Error('Fotoğraf çekilemedi. Tekrar dene.');
      }
      setPhoto({ uri: shot.uri, width: shot.width, height: shot.height });
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      setStep('location');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fotoğraf çekilemedi.');
    } finally {
      setCapturing(false);
    }
  }, [capturing]);

  const pickOnMap = useCallback(
    (latitude: number, longitude: number) => {
      setFix((current) => ({
        latitude,
        longitude,
        accuracyM: Math.max(current?.accuracyM ?? 0, 30),
      }));
      setManualPin(true);
      setLocationError(null);
      setAddressText(null);
    },
    [],
  );

  const goNext = useCallback(() => {
    const index = STEP_ORDER.indexOf(step);
    const next = STEP_ORDER[index + 1];
    if (next) {
      void Haptics.selectionAsync();
      setStep(next);
    }
  }, [step]);

  const goBack = useCallback(() => {
    const index = STEP_ORDER.indexOf(step);
    if (index <= 0) {
      router.back();
      return;
    }
    setError(null);
    setStep(STEP_ORDER[index - 1] ?? 'photo');
  }, [step]);

  // Android donanım geri tuşu adımlar arasında geri gider.
  useEffect(() => {
    if (Platform.OS !== 'android' || step === 'photo' || step === 'success') {
      return;
    }
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      goBack();
      return true;
    });
    return () => subscription.remove();
  }, [goBack, step]);

  const submit = useCallback(async () => {
    if (submitting || !photo || !fix) {
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const currentDrift =
        driftRef.current ?? (await measureClockDriftSeconds());
      driftRef.current = currentDrift;
      if (currentDrift !== null && currentDrift < -CLOCK_DRIFT_WARN_SECONDS * 2) {
        setError(
          `Cihaz saati sunucudan ${Math.abs(currentDrift)} sn ileride. Lütfen saat ayarlarını düzeltip tekrar dene.`,
        );
        return;
      }

      const clientReportId = Crypto.randomUUID();
      const capturedAt = new Date().toISOString();
      const prepared = await prepareImage(photo.uri, clientReportId, photo.width);

      const item: QueueItem = {
        clientReportId,
        violationType,
        capturedAt,
        createdAt: capturedAt,
        latitude: fix.latitude,
        longitude: fix.longitude,
        accuracyM: fix.accuracyM,
        gpsSource: manualPin ? 'manual' : 'device',
        clockDriftSeconds: currentDrift,
        description: description.trim().length > 0 ? description.trim() : null,
        addressText,
        imageUri: prepared.uri,
        imageWidth: prepared.width,
        imageHeight: prepared.height,
        mimeType: 'image/jpeg',
        status: 'pending',
        retryable: true,
        attempts: 0,
        lastError: null,
      };

      await enqueue(item);
      const summary = await flushQueue();
      const sent = summary.succeeded.find(
        (entry) => entry.clientReportId === clientReportId,
      );

      if (sent) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setResult({ kind: 'sent', trackingCode: sent.trackingCode });
        setStep('success');
        return;
      }

      const stored = (await loadQueue()).find(
        (entry) => entry.clientReportId === clientReportId,
      );

      if (stored?.status === 'failed') {
        setResult({ kind: 'failed', message: stored.lastError });
      } else {
        setResult({ kind: 'queued' });
      }
      setStep('success');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'İhbar gönderilemedi. Tekrar dene.',
      );
    } finally {
      setSubmitting(false);
    }
  }, [
    addressText,
    description,
    fix,
    manualPin,
    photo,
    submitting,
    violationType,
  ]);

  const copyCode = useCallback(async () => {
    if (result?.kind !== 'sent') {
      return;
    }
    await Clipboard.setStringAsync(result.trackingCode);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setCopied(true);
    setTimeout(() => setCopied(false), 2200);
  }, [result]);

  if (step === 'success' && result) {
    return (
      <SuccessScreen
        result={result}
        copied={copied}
        onCopy={() => void copyCode()}
        onClose={() => router.replace('/reports')}
      />
    );
  }

  if (step === 'photo') {
    return (
      <View style={styles.cameraRoot}>
        {permission?.granted ? (
          <CameraView
            ref={cameraRef}
            style={StyleSheet.absoluteFill}
            facing="back"
            enableTorch={torch}
          />
        ) : (
          <View style={styles.permissionBox}>
            <View style={styles.permissionIcon}>
              <Ionicons name="camera-outline" size={30} color={colors.surface} />
            </View>
            <Text style={styles.permissionTitle}>Kameraya erişim gerekli</Text>
            <Text style={styles.permissionText}>
              İhbarda yalnızca canlı kamera ile çekilen fotoğraf kullanılır. Böylece
              konum, zaman ve görüntü aynı ana ait olur.
            </Text>
            <PrimaryButton
              label="Kamera izni ver"
              tone="accent"
              onPress={() => void requestPermission()}
            />
            <Pressable onPress={() => router.back()} hitSlop={8}>
              <Text style={styles.permissionCancel}>Vazgeç</Text>
            </Pressable>
          </View>
        )}

        <View style={[styles.cameraTop, { paddingTop: insets.top + spacing.sm }]}>
          <IconButton
            icon="close"
            label="İhbarı kapat"
            onPress={() => router.back()}
          />
          <View style={styles.cameraGuide}>
            <Text style={styles.cameraGuideText}>İhlali çerçeveye al</Text>
          </View>
          <IconButton
            icon={torch ? 'flash' : 'flash-off'}
            label="Flaş"
            onPress={() => setTorch((current) => !current)}
          />
        </View>

        <View style={[styles.cameraBottom, { paddingBottom: insets.bottom + spacing.lg }]}>
          <StepDots active={0} />
          <Text style={styles.cameraHint}>
            Sokak, kaldırım ve engeli net görecek şekilde fotoğrafla.
          </Text>
          <View style={styles.shutterRow}>
            <View style={styles.shutterSide} />
            <Pressable
              onPress={() => void capture()}
              disabled={!permission?.granted || capturing}
              style={({ pressed }) => [
                styles.shutter,
                (!permission?.granted || capturing) && styles.shutterDisabled,
                pressed && styles.shutterPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Fotoğraf çek"
            >
              {capturing ? (
                <ActivityIndicator color={colors.ink} />
              ) : (
                <View style={styles.shutterInner} />
              )}
            </Pressable>
            <View style={styles.shutterSide}>
              {photo ? (
                <Image
                  source={{ uri: photo.uri }}
                  style={styles.retakeThumb}
                  accessibilityLabel="Çekilen fotoğraf"
                />
              ) : null}
            </View>
          </View>
        </View>

        {error ? (
          <View style={[styles.cameraBanner, { top: insets.top + 72 }]}>
            <Text style={styles.cameraBannerText}>{error}</Text>
          </View>
        ) : null}
      </View>
    );
  }

  const stepIndex = STEP_ORDER.indexOf(step);

  return (
    <Screen edges={['top', 'bottom']} style={styles.root}>
      <StepHeader
        index={stepIndex}
        onBack={goBack}
        title={step === 'location' ? 'Konum doğru mu?' : undefined}
      />

      {step === 'location' ? (
        <LocationStep
          fix={fix}
          manualPin={manualPin}
          locating={locating}
          locationError={locationError}
          addressText={addressText}
          onRefresh={() => void loadFix()}
          onPick={pickOnMap}
          onNext={goNext}
        />
      ) : null}

      {step === 'category' ? (
        <CategoryStep
          selected={violationType}
          onSelect={(code) => {
            setViolationType(code);
            void Haptics.selectionAsync();
          }}
          onNext={goNext}
        />
      ) : null}

      {step === 'details' ? (
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.flex}
        >
          <DetailsStep
            photo={photo}
            fix={fix}
            manualPin={manualPin}
            addressText={addressText}
            violationType={violationType}
            description={description}
            onChangeDescription={setDescription}
            error={error}
            submitting={submitting}
            onSubmit={() => void submit()}
          />
        </KeyboardAvoidingView>
      ) : null}
    </Screen>
  );
}

function StepHeader({
  index,
  onBack,
  title,
}: {
  index: number;
  onBack: () => void;
  title?: string;
}) {
  return (
    <View style={styles.stepHeader}>
      <View style={styles.stepHeaderTop}>
        <IconButton icon="chevron-back" label="Geri" onPress={onBack} dark />
        <View style={styles.stepHeaderTitle}>
          <Text style={styles.stepTitle}>{title ?? STEP_LABELS[index]}</Text>
          <Text style={styles.stepCount}>
            Adım {index + 1} / {STEP_LABELS.length}
          </Text>
        </View>
        <View style={styles.iconSpacer} />
      </View>
      <StepDots active={index} />
    </View>
  );
}

function StepDots({ active, light }: { active: number; light?: boolean }) {
  return (
    <View style={styles.dots}>
      {STEP_LABELS.map((label, index) => (
        <View
          key={label}
          style={[
            styles.dot,
            index <= active && (light ? styles.dotActiveLight : styles.dotActive),
          ]}
        />
      ))}
    </View>
  );
}

function IconButton({
  icon,
  label,
  onPress,
  dark,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
  dark?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.iconButton,
        dark && styles.iconButtonDark,
        pressed && styles.pressed,
      ]}
    >
      <Ionicons name={icon} size={22} color={dark ? colors.ink : colors.surface} />
    </Pressable>
  );
}

function LocationStep({
  fix,
  manualPin,
  locating,
  locationError,
  addressText,
  onRefresh,
  onPick,
  onNext,
}: {
  fix: GeoFix | null;
  manualPin: boolean;
  locating: boolean;
  locationError: string | null;
  addressText: string | null;
  onRefresh: () => void;
  onPick: (latitude: number, longitude: number) => void;
  onNext: () => void;
}) {
  const center = fix ?? DEFAULT_CENTER;
  const accuracy = fix?.accuracyM ?? null;
  const tone =
    accuracy === null
      ? 'warning'
      : accuracy <= TARGET_GPS_ACCURACY_M
        ? 'success'
        : accuracy <= HARD_GPS_ACCURACY_M
          ? 'warning'
          : 'danger';
  const accuracyText =
    accuracy === null
      ? 'Konum bekleniyor'
      : accuracy <= TARGET_GPS_ACCURACY_M
        ? `Konum hassasiyeti iyi · ${formatAccuracy(accuracy)}`
        : accuracy <= HARD_GPS_ACCURACY_M
          ? `Konum hassasiyeti orta · ${formatAccuracy(accuracy)}`
          : `Konum hassasiyeti zayıf · ${formatAccuracy(accuracy)}`;

  return (
    <>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.lead}>
          İhbarın doğru ekibe ulaşması için konumunu doğrula. Gerekirse haritaya
          dokunarak noktayı düzelt.
        </Text>

        <View style={styles.mapWrap}>
          <MiniMap
            latitude={center.latitude}
            longitude={center.longitude}
            height={280}
            onPick={onPick}
          />
          {locating ? (
            <View style={styles.mapOverlay}>
              <ActivityIndicator color={colors.ink} />
              <Text style={styles.mapOverlayText}>Konumun bulunuyor…</Text>
            </View>
          ) : null}
        </View>

        <Card style={styles.locationCard}>
          <View style={styles.locationRow}>
            <View
              style={[
                styles.locationIcon,
                tone === 'success' && { backgroundColor: colors.successSoft },
                tone === 'danger' && { backgroundColor: colors.dangerSoft },
              ]}
            >
              <Ionicons
                name={
                  tone === 'success'
                    ? 'checkmark-circle'
                    : tone === 'danger'
                      ? 'alert-circle'
                      : 'navigate-circle'
                }
                size={22}
                color={
                  tone === 'success'
                    ? colors.success
                    : tone === 'danger'
                      ? colors.danger
                      : colors.warning
                }
              />
            </View>
            <View style={styles.locationBody}>
              <Text style={styles.locationTitle}>{accuracyText}</Text>
              <Text style={styles.locationMeta} numberOfLines={2}>
                {addressText ??
                  (manualPin
                    ? 'Konumu haritadan elle seçtin'
                    : 'Adres bilgisi alınamadı; konum yine de kaydedilir')}
              </Text>
            </View>
          </View>

          <View style={styles.locationActions}>
            <SecondaryButton
              label={locating ? 'Aranıyor…' : 'Konumumu kullan'}
              icon="locate-outline"
              onPress={onRefresh}
              disabled={locating}
              style={styles.locationAction}
            />
            {manualPin ? <Badge label="Elle seçildi" tone="accent" /> : null}
          </View>
        </Card>

        {locationError ? (
          <Notice
            tone="danger"
            icon="location-outline"
            title="Konum alınamadı"
            message={locationError}
          />
        ) : null}

        <Notice
          icon="shield-checkmark-outline"
          title="Konumun gizli kalır"
          message="Kamuya açık haritada tam konumun değil, yaklaşık bölge gösterilir."
        />
      </ScrollView>

      <View style={styles.footer}>
        <PrimaryButton
          label="Konum doğru"
          icon="arrow-forward"
          onPress={onNext}
          disabled={!fix || locating}
        />
      </View>
    </>
  );
}

function CategoryStep({
  selected,
  onSelect,
  onNext,
}: {
  selected: ViolationType;
  onSelect: (code: ViolationType) => void;
  onNext: () => void;
}) {
  return (
    <>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.lead}>Sokakta gördüğün sorun hangisine uyuyor?</Text>

        <View style={styles.categoryList}>
          {VIOLATION_TYPES.map((type) => {
            const active = type.code === selected;
            return (
              <Pressable
                key={type.code}
                onPress={() => onSelect(type.code)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={({ pressed }) => [
                  styles.categoryCard,
                  active && styles.categoryCardActive,
                  pressed && styles.pressed,
                ]}
              >
                <View
                  style={[
                    styles.categoryIcon,
                    active && styles.categoryIconActive,
                  ]}
                >
                  <Ionicons
                    name={type.icon}
                    size={22}
                    color={active ? colors.ink : colors.muted}
                  />
                </View>
                <View style={styles.categoryBody}>
                  <Text
                    style={[
                      styles.categoryTitle,
                      active && styles.categoryTitleActive,
                    ]}
                  >
                    {type.label}
                  </Text>
                  <Text style={styles.categoryText}>{type.description}</Text>
                </View>
                <Ionicons
                  name={active ? 'checkmark-circle' : 'ellipse-outline'}
                  size={22}
                  color={active ? colors.ink : colors.line}
                />
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <PrimaryButton label="Devam et" icon="arrow-forward" onPress={onNext} />
      </View>
    </>
  );
}

function DetailsStep({
  photo,
  fix,
  manualPin,
  addressText,
  violationType,
  description,
  onChangeDescription,
  error,
  submitting,
  onSubmit,
}: {
  photo: CapturedPhoto | null;
  fix: GeoFix | null;
  manualPin: boolean;
  addressText: string | null;
  violationType: ViolationType;
  description: string;
  onChangeDescription: (value: string) => void;
  error: string | null;
  submitting: boolean;
  onSubmit: () => void;
}) {
  const meta = violationMeta(violationType);

  return (
    <>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.summaryRow}>
          {photo ? (
            <Image source={{ uri: photo.uri }} style={styles.summaryPhoto} />
          ) : (
            <View style={[styles.summaryPhoto, styles.summaryPhotoEmpty]}>
              <Ionicons name="image-outline" size={22} color={colors.muted} />
            </View>
          )}
          <View style={styles.summaryBody}>
            <Text style={styles.summaryTitle}>{meta.label}</Text>
            <Text style={styles.summaryMeta} numberOfLines={2}>
              {addressText ?? 'Konum seçildi'} · {formatAccuracy(fix?.accuracyM)}
            </Text>
            <Badge
              label={manualPin ? 'Konumu elle seçtin' : 'Konum cihazdan'}
              tone={manualPin ? 'accent' : 'neutral'}
            />
          </View>
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>Eklemek istediğin bir not var mı?</Text>
          <TextInput
            value={description}
            onChangeText={onChangeDescription}
            placeholder="Örn. Kaldırımı tamamen kapatan bir araç var."
            placeholderTextColor={colors.muted}
            multiline
            maxLength={500}
            style={styles.textArea}
            accessibilityLabel="İhbar notu"
          />
          <Text style={styles.counter}>{description.length}/500</Text>
        </View>

        {error ? (
          <Notice tone="danger" icon="alert-circle-outline" title="Gönderilemedi" message={error} />
        ) : null}

        <Notice
          icon="lock-closed-outline"
          title="Kimliğin paylaşılmaz"
          message="Yüzler ve plakalar otomatik gizlenir. İhbarın takip koduyla anonim olarak izlenir."
        />
      </ScrollView>

      <View style={styles.footer}>
        <PrimaryButton
          label={submitting ? 'Gönderiliyor…' : 'İhbarı gönder'}
          icon="paper-plane-outline"
          onPress={onSubmit}
          loading={submitting}
          disabled={submitting}
        />
      </View>
    </>
  );
}

function SuccessScreen({
  result,
  copied,
  onCopy,
  onClose,
}: {
  result: SendResult;
  copied: boolean;
  onCopy: () => void;
  onClose: () => void;
}) {
  const sent = result.kind === 'sent';
  const failed = result.kind === 'failed';

  return (
    <Screen edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.successContent}>
        <View
          style={[
            styles.successIcon,
            sent && { backgroundColor: colors.successSoft },
            failed && { backgroundColor: colors.dangerSoft },
          ]}
        >
          <Ionicons
            name={
              sent ? 'checkmark-circle' : failed ? 'alert-circle' : 'cloud-upload'
            }
            size={44}
            color={sent ? colors.success : failed ? colors.danger : '#92400E'}
          />
        </View>

        <Text style={styles.successTitle}>
          {sent
            ? 'İhbarın bize ulaştı'
            : failed
              ? 'İhbar kaydedilemedi'
              : 'İhbarın sıraya alındı'}
        </Text>

        <Text style={styles.successText}>
          {sent
            ? 'İhbarın belediyeye iletildi. Durumu aşağıdaki takip koduyla her yerden görebilirsin.'
            : failed
              ? 'İhbarın cihazında saklandı ama sunucu kabul etmedi. Taslaklar bölümünden tekrar deneyebilirsin.'
              : 'İnternet bağlantısı gelince ihbarın otomatik gönderilecek. Görsel ve konum cihazında güvende.'}
        </Text>

        {sent ? (
          <Pressable
            onPress={onCopy}
            style={({ pressed }) => [styles.codeCard, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel="Takip kodunu kopyala"
          >
            <Text style={styles.codeLabel}>Takip kodun</Text>
            <Text style={styles.codeValue}>{result.trackingCode}</Text>
            <View style={styles.copyRow}>
              <Ionicons
                name={copied ? 'checkmark' : 'copy-outline'}
                size={16}
                color={colors.muted}
              />
              <Text style={styles.copyText}>
                {copied ? 'Kopyalandı' : 'Kopyalamak için dokun'}
              </Text>
            </View>
          </Pressable>
        ) : null}

        <Notice
          tone={failed ? 'danger' : sent ? 'success' : 'accent'}
          icon={sent ? 'shield-checkmark-outline' : 'information-circle-outline'}
          title={sent ? 'Katkın için teşekkürler' : 'Ne olacak?'}
          message={
            sent
              ? 'Saha ekibi ihbarı inceleyip durumunu güncelleyecek. Kodunu kaybetme.'
              : 'Taslaklar bölümünden gönderimi elle de başlatabilirsin.'
          }
        />

        <View style={styles.successActions}>
          <PrimaryButton label="İhbarlarım" icon="document-text-outline" onPress={onClose} />
          <SecondaryButton
            label="Haritaya dön"
            icon="map-outline"
            onPress={() => router.replace('/')}
          />
          {failed ? (
            <SecondaryButton
              label="Taslakları aç"
              icon="cloud-upload-outline"
              onPress={() => router.replace('/drafts')}
            />
          ) : null}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  root: {
    backgroundColor: colors.bg,
  },
  content: {
    padding: spacing.screen,
    paddingBottom: spacing.xl,
    gap: spacing.lg,
  },
  lead: {
    ...typography.body,
    color: colors.muted,
  },
  stepHeader: {
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    gap: spacing.md,
    backgroundColor: colors.bg,
  },
  stepHeaderTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  stepHeaderTitle: {
    flex: 1,
    alignItems: 'center',
    gap: 1,
  },
  stepTitle: {
    ...typography.subtitle,
    color: colors.ink,
  },
  stepCount: {
    ...typography.tiny,
    color: colors.muted,
    fontWeight: '400',
  },
  iconSpacer: {
    width: 40,
    height: 40,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(7, 11, 18, 0.4)',
  },
  iconButtonDark: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  dots: {
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'center',
  },
  dot: {
    height: 4,
    flex: 1,
    maxWidth: 64,
    borderRadius: 2,
    backgroundColor: colors.line,
  },
  dotActive: {
    backgroundColor: colors.ink,
  },
  dotActiveLight: {
    backgroundColor: colors.accent,
  },
  mapWrap: {
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  mapOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(246,247,249,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  mapOverlayText: {
    ...typography.caption,
    color: colors.ink,
  },
  locationCard: {
    gap: spacing.md,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  locationIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.warningSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationBody: {
    flex: 1,
    gap: 2,
  },
  locationTitle: {
    ...typography.label,
    color: colors.ink,
  },
  locationMeta: {
    ...typography.caption,
    color: colors.muted,
  },
  locationActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  locationAction: {
    flex: 1,
  },
  footer: {
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    backgroundColor: colors.bg,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  categoryList: {
    gap: spacing.sm,
  },
  categoryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.md,
  },
  categoryCardActive: {
    borderColor: colors.ink,
    borderWidth: 2,
  },
  categoryIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryIconActive: {
    backgroundColor: colors.accentSoft,
  },
  categoryBody: {
    flex: 1,
    gap: 2,
  },
  categoryTitle: {
    ...typography.label,
    fontSize: 16,
    color: colors.ink,
  },
  categoryTitleActive: {
    color: colors.ink,
  },
  categoryText: {
    ...typography.caption,
    color: colors.muted,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.md,
    alignItems: 'center',
  },
  summaryPhoto: {
    width: 72,
    height: 72,
    borderRadius: radius.sm,
    backgroundColor: colors.bg,
  },
  summaryPhotoEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryBody: {
    flex: 1,
    gap: spacing.xs,
  },
  summaryTitle: {
    ...typography.subtitle,
    color: colors.ink,
  },
  summaryMeta: {
    ...typography.caption,
    color: colors.muted,
  },
  field: {
    gap: spacing.sm,
  },
  fieldLabel: {
    ...typography.label,
    color: colors.ink,
  },
  textArea: {
    minHeight: 120,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.md,
    ...typography.body,
    color: colors.ink,
    textAlignVertical: 'top',
  },
  counter: {
    ...typography.tiny,
    color: colors.muted,
    textAlign: 'right',
    fontWeight: '400',
  },
  cameraRoot: {
    flex: 1,
    backgroundColor: colors.camera,
  },
  cameraTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    gap: spacing.md,
  },
  cameraGuide: {
    flex: 1,
    alignItems: 'center',
  },
  cameraGuideText: {
    ...typography.label,
    color: colors.surface,
    textShadowColor: 'rgba(0,0,0,0.4)',
    textShadowRadius: 4,
  },
  cameraBottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.xl,
    gap: spacing.lg,
    backgroundColor: 'rgba(7, 11, 18, 0.55)',
    paddingTop: spacing.lg,
  },
  cameraHint: {
    ...typography.caption,
    color: 'rgba(248,250,252,0.85)',
    textAlign: 'center',
  },
  shutterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  shutterSide: {
    width: 64,
    alignItems: 'center',
  },
  shutter: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 4,
    borderColor: 'rgba(255,255,255,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.accent,
  },
  shutterDisabled: {
    opacity: 0.5,
  },
  shutterPressed: {
    transform: [{ scale: 0.95 }],
  },
  retakeThumb: {
    width: 52,
    height: 52,
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: colors.surface,
  },
  cameraBanner: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    backgroundColor: 'rgba(185, 28, 28, 0.95)',
    borderRadius: radius.md,
    padding: spacing.md,
  },
  cameraBannerText: {
    ...typography.caption,
    color: colors.surface,
  },
  permissionBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.md,
  },
  permissionIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  permissionTitle: {
    ...typography.title,
    color: colors.surface,
    textAlign: 'center',
  },
  permissionText: {
    ...typography.body,
    color: 'rgba(248,250,252,0.75)',
    textAlign: 'center',
  },
  permissionCancel: {
    ...typography.label,
    color: 'rgba(248,250,252,0.75)',
    padding: spacing.sm,
  },
  successContent: {
    padding: spacing.screen,
    paddingTop: spacing.xxl,
    gap: spacing.lg,
    alignItems: 'stretch',
  },
  successIcon: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  successTitle: {
    ...typography.display,
    color: colors.ink,
    textAlign: 'center',
  },
  successText: {
    ...typography.body,
    color: colors.muted,
    textAlign: 'center',
  },
  codeCard: {
    backgroundColor: colors.ink,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.xs,
    alignItems: 'center',
    ...shadow,
  },
  codeLabel: {
    ...typography.tiny,
    color: 'rgba(248,250,252,0.65)',
  },
  codeValue: {
    ...typography.display,
    color: colors.surface,
    letterSpacing: 3,
  },
  copyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: spacing.xs,
  },
  copyText: {
    ...typography.tiny,
    color: 'rgba(248,250,252,0.7)',
    fontWeight: '400',
  },
  successActions: {
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  pressed: {
    opacity: 0.85,
  },
});
