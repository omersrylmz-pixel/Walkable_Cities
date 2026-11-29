import { useCallback, useEffect, useState } from 'react';

import { getPublicReport } from '@/lib/api';
import {
  applyRemoteStatus,
  loadHistory,
  subscribeHistory,
} from '@/lib/history';
import type { LocalReport } from '@/lib/types';

export function useHistory() {
  const [items, setItems] = useState<LocalReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const reload = useCallback(async () => {
    setItems(await loadHistory());
  }, []);

  useEffect(() => {
    let active = true;

    void loadHistory().then((loaded) => {
      if (active) {
        setItems(loaded);
        setLoading(false);
      }
    });

    return subscribeHistory(() => {
      void loadHistory().then((loaded) => {
        if (active) {
          setItems(loaded);
        }
      });
    });
  }, []);

  /** Takip kodlarıyla durumları sunucudan tazeler. */
  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const current = await loadHistory();
      await Promise.all(
        current.map(async (item) => {
          try {
            const remote = await getPublicReport(item.trackingCode);
            if (remote) {
              await applyRemoteStatus(remote);
            }
          } catch {
            // Çevrimdışıysa yerel durum korunur.
          }
        }),
      );
      setItems(await loadHistory());
    } finally {
      setRefreshing(false);
    }
  }, []);

  return { items, loading, refreshing, refresh, reload };
}
