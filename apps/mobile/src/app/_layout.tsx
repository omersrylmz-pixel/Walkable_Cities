import NetInfo from '@react-native-community/netinfo';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { flushQueue } from '@/lib/queue';
import { colors } from '@/theme';

export default function RootLayout() {
  useEffect(() => {
    // Açılışta ve bağlantı geldiğinde bekleyen taslakları gönder.
    void flushQueue();

    const unsubscribeNet = NetInfo.addEventListener((state) => {
      if (state.isConnected && state.isInternetReachable !== false) {
        void flushQueue();
      }
    });

    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void flushQueue();
      }
    });

    return () => {
      unsubscribeNet();
      appState.remove();
    };
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.ink,
          headerTitleStyle: { fontWeight: '700' },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="report"
          options={{ presentation: 'fullScreenModal', headerShown: false }}
        />
        <Stack.Screen name="report-detail" options={{ title: 'İhbar detayı' }} />
        <Stack.Screen name="drafts" options={{ title: 'Taslaklar' }} />
        <Stack.Screen name="track" options={{ title: 'Takip kodu' }} />
      </Stack>
    </SafeAreaProvider>
  );
}
