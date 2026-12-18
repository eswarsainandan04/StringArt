import { useState, useEffect, useCallback } from 'react';
import { BACKEND_URL } from '@/utils/config';
import { TokenStorage } from '@/utils/tokenstorage';

// Module-level cache & listeners to synchronously broadcast balance updates across all screens
let cachedWallet: number | null = null;
const listeners = new Set<(wallet: number) => void>();

function broadcastWallet(newWallet: number) {
  cachedWallet = newWallet;
  listeners.forEach((listener) => {
    try {
      listener(newWallet);
    } catch (e) {
      console.warn('[useWallet] Listener error:', e);
    }
  });
}

export function useWallet() {
  const [wallet, setLocalWallet] = useState<number | null>(cachedWallet);
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    const handleUpdate = (val: number) => {
      setLocalWallet(val);
    };
    listeners.add(handleUpdate);
    return () => {
      listeners.delete(handleUpdate);
    };
  }, []);

  const refreshWallet = useCallback(async (): Promise<number> => {
    try {
      setLoading(true);
      let token = await TokenStorage.getAccessToken();
      const currentUser = await TokenStorage.getUser();

      if (!token || !currentUser) {
        return cachedWallet ?? 0;
      }

      // Fetch live balance from credits table via /api/payment/balance
      let res = await fetch(`${BACKEND_URL}/api/payments/balance`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });

      // 401 Auto-Refresh handling
      if (res.status === 401) {
        const refreshToken = await TokenStorage.getRefreshToken();
        if (refreshToken) {
          try {
            const refreshRes = await fetch(`${BACKEND_URL}/api/auth/refresh`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                user_id: currentUser.user_id,
                refresh_token: refreshToken,
              }),
            });

            if (refreshRes.ok) {
              const refreshData = await refreshRes.json();
              token = refreshData.access_token;
              if (token) {
                await TokenStorage.saveAuth({
                  access_token: token,
                  refresh_token: refreshToken,
                  user: currentUser,
                });

                res = await fetch(`${BACKEND_URL}/api/payments/balance`, {
                  method: 'GET',
                  headers: {
                    'Content-Type': 'application/json',
                    Accept: 'application/json',
                    Authorization: `Bearer ${token}`,
                  },
                });
              }
            }
          } catch (refreshErr) {
            console.warn('[useWallet] Token refresh error:', refreshErr);
          }
        }
      }

      if (res.ok) {
        const data = await res.json();
        const bal = typeof data.wallet === 'number' ? data.wallet : 0;
        broadcastWallet(bal);
        return bal;
      }
    } catch (err) {
      console.warn('[useWallet] Fetch wallet error:', err);
    } finally {
      setLoading(false);
    }

    return cachedWallet ?? 0;
  }, []);

  const deductOneCredit = useCallback(() => {
    const current = cachedWallet ?? 0;
    const nextVal = Math.max(0, current - 1);
    broadcastWallet(nextVal);
  }, []);

  const updateWallet = useCallback((val: number) => {
    broadcastWallet(val);
  }, []);

  useEffect(() => {
    refreshWallet();
  }, [refreshWallet]);

  return {
    wallet: wallet ?? cachedWallet ?? 0,
    loading,
    refreshWallet,
    deductOneCredit,
    setWallet: updateWallet,
  };
}
