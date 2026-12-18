import { useState, useEffect, useCallback } from 'react';
import { TokenStorage } from '@/utils/tokenstorage';
import { BACKEND_URL } from '@/utils/config';
import { CreatedArt } from '@/hooks/useStringGeneration';

export interface UserProfile {
  user_id: string;
  name: string;
  email: string;
}

export interface HomeStats {
  total_arts: number;
  pending_arts: number;
  completed_arts: number;
}

export function useHomePage(onSessionExpired?: () => void) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [stats, setStats] = useState<HomeStats>({
    total_arts: 0,
    pending_arts: 0,
    completed_arts: 0,
  });
  const [completedArts, setCompletedArts] = useState<CreatedArt[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const getValidToken = async (): Promise<string | null> => {
    let accessToken = await TokenStorage.getAccessToken();
    const currentUser = await TokenStorage.getUser();

    if (!accessToken || !currentUser) {
      if (onSessionExpired) onSessionExpired();
      return null;
    }
    return accessToken;
  };

  const fetchHomeData = useCallback(
    async (isPullToRefresh: boolean = false) => {
      if (isPullToRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        let token = await getValidToken();
        if (!token) {
          setLoading(false);
          setRefreshing(false);
          return;
        }

        // 1. Fetch Stats & 2. Fetch Latest 5 Completed Arts in parallel
        const [statsRes, listRes] = await Promise.all([
          fetch(`${BACKEND_URL}/api/home/stats`, {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: 'application/json',
            },
          }),
          fetch(`${BACKEND_URL}/api/home/list`, {
            method: 'GET',
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: 'application/json',
            },
          }),
        ]);

        // Check if token expired
        if (statsRes.status === 401 || listRes.status === 401) {
          const refreshToken = await TokenStorage.getRefreshToken();
          if (refreshToken) {
            const refreshRes = await fetch(`${BACKEND_URL}/api/auth/refresh`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ refresh_token: refreshToken }),
            });

            if (refreshRes.ok) {
              const refreshData = await refreshRes.json();
              token = refreshData.access_token;
              if (token) {
                await TokenStorage.saveTokens(token, refreshToken);
              }

              // Retry both requests with new token
              const [retryStats, retryList] = await Promise.all([
                fetch(`${BACKEND_URL}/api/home/stats`, {
                  method: 'GET',
                  headers: {
                    Authorization: `Bearer ${token}`,
                    Accept: 'application/json',
                  },
                }),
                fetch(`${BACKEND_URL}/api/home/list`, {
                  method: 'GET',
                  headers: {
                    Authorization: `Bearer ${token}`,
                    Accept: 'application/json',
                  },
                }),
              ]);

              if (retryStats.ok) {
                const sData = await retryStats.json();
                setStats({
                  total_arts: sData.total_arts ?? sData.stats?.total_arts ?? 0,
                  pending_arts: sData.pending_arts ?? sData.stats?.pending_arts ?? 0,
                  completed_arts: sData.completed_arts ?? sData.stats?.completed_arts ?? 0,
                });
              }

              if (retryList.ok) {
                const lData = await retryList.json();
                setCompletedArts(lData.arts ?? []);
              }
              return;
            }
          }

          if (onSessionExpired) onSessionExpired();
          return;
        }

        if (statsRes.ok) {
          const sData = await statsRes.json();
          setStats({
            total_arts: sData.total_arts ?? sData.stats?.total_arts ?? 0,
            pending_arts: sData.pending_arts ?? sData.stats?.pending_arts ?? 0,
            completed_arts: sData.completed_arts ?? sData.stats?.completed_arts ?? 0,
          });
        }

        if (listRes.ok) {
          const lData = await listRes.json();
          setCompletedArts(lData.arts ?? []);
        }
      } catch (err: any) {
        console.error('[useHomePage] Fetch error:', err);
        setError(err.message || 'Failed to load home data');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [onSessionExpired]
  );

  useEffect(() => {
    TokenStorage.getUser().then((savedUser) => {
      if (savedUser) setUser(savedUser);
    });
    fetchHomeData();
  }, [fetchHomeData]);

  const handleLogout = useCallback(
    async (onLogoutSuccess?: () => void) => {
      await TokenStorage.clearAuth();
      setUser(null);
      if (onLogoutSuccess) {
        onLogoutSuccess();
      } else if (onSessionExpired) {
        onSessionExpired();
      }
    },
    [onSessionExpired]
  );

  return {
    user,
    stats,
    completedArts,
    loading,
    refreshing,
    error,
    refresh: () => fetchHomeData(true),
    handleLogout,
  };
}
