import { useState, useCallback, useEffect } from 'react';
import { TokenStorage } from '@/utils/tokenstorage';
import { BACKEND_URL } from '@/utils/config';
import { CreatedArt } from '@/hooks/useStringGeneration';

export interface ArtItem {
  art_id: string;
  user_id: string;
  art_name: string;
  lines: number;
  nails?: number;
  thread: string;
  image_url: string | null;
  original_image_url?: string | null;
  canvas_image_url?: string | null;
  has_gcode: boolean;
  gcode_url?: string | null;
  gcode?: string | null;
  script_url?: string | null;
  stringart_url?: string | null;
  is_unlock?: boolean;
  status: 'completed' | 'pending';
  is_completed: boolean;
  created_at?: string | null;
  updated_at?: string | null;
}

export type ArtsTabType = 'completed' | 'pending';

export function useArtsView(onSessionExpired?: () => void) {
  const [activeTab, setActiveTab] = useState<ArtsTabType>('completed');
  const [completedArts, setCompletedArts] = useState<ArtItem[]>([]);
  const [pendingArts, setPendingArts] = useState<ArtItem[]>([]);
  const [allArts, setAllArts] = useState<ArtItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchMyArts = useCallback(
    async (isPullToRefresh: boolean = false) => {
      if (isPullToRefresh) {
        setIsRefreshing(true);
      } else {
        setIsLoading(true);
      }
      setError(null);

      try {
        let accessToken = await TokenStorage.getAccessToken();
        const currentUser = await TokenStorage.getUser();

        if (!accessToken || !currentUser) {
          setError('User session expired. Please log in.');
          if (onSessionExpired) onSessionExpired();
          return;
        }

        let response = await fetch(`${BACKEND_URL}/api/my-arts`, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            Accept: 'application/json',
          },
        });

        // Handle expired token with silent refresh
        if (response.status === 401) {
          const refreshToken = await TokenStorage.getRefreshToken();
          if (refreshToken) {
            try {
              const refreshRes = await fetch(`${BACKEND_URL}/api/auth/refresh`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ refresh_token: refreshToken }),
              });
              if (refreshRes.ok) {
                const refreshData = await refreshRes.json();
                accessToken = refreshData.access_token;
                await TokenStorage.saveAuth({
                  access_token: refreshData.access_token,
                  refresh_token: refreshData.refresh_token,
                  user: refreshData.user || currentUser,
                });

                // Retry with new token
                response = await fetch(`${BACKEND_URL}/api/my-arts`, {
                  method: 'GET',
                  headers: {
                    Authorization: `Bearer ${accessToken}`,
                    Accept: 'application/json',
                  },
                });
              } else {
                await TokenStorage.clearAuth();
                if (onSessionExpired) onSessionExpired();
                return;
              }
            } catch {
              await TokenStorage.clearAuth();
              if (onSessionExpired) onSessionExpired();
              return;
            }
          } else {
            await TokenStorage.clearAuth();
            if (onSessionExpired) onSessionExpired();
            return;
          }
        }

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          throw new Error(errData.detail || `Failed to fetch arts (${response.status})`);
        }

        const data = await response.json();
        const completed: ArtItem[] = data.completed || [];
        const pending: ArtItem[] = data.pending || [];
        const combined = [...completed, ...pending];
        combined.sort((a, b) => {
          const tA = a.created_at ? new Date(a.created_at).getTime() : 0;
          const tB = b.created_at ? new Date(b.created_at).getTime() : 0;
          return tB - tA;
        });
        const arts: ArtItem[] = data.arts && data.arts.length > 0 ? data.arts : combined;

        setCompletedArts(completed);
        setPendingArts(pending);
        setAllArts(arts);
      } catch (err: any) {
        console.error('Failed to load my arts:', err);
        setError(err.message || 'Could not load your arts. Please check connection.');
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [onSessionExpired]
  );

  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);

  /**
   * Permanently deletes an art project, its images, canvas preview, and G-code.
   * Optimistically updates local state for immediate UI reaction.
   */
  const deleteArt = useCallback(
    async (artId: string): Promise<boolean> => {
      if (!artId) return false;
      setIsDeletingId(artId);
      setError(null);

      try {
        let accessToken = await TokenStorage.getAccessToken();
        const currentUser = await TokenStorage.getUser();

        if (!accessToken || !currentUser) {
          setError('User session expired. Please log in.');
          if (onSessionExpired) onSessionExpired();
          return false;
        }

        let response = await fetch(
          `${BACKEND_URL}/api/delete-art?art_id=${encodeURIComponent(artId)}`,
          {
            method: 'DELETE',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              Accept: 'application/json',
            },
          }
        );

        // Silent token refresh retry
        if (response.status === 401) {
          const refreshToken = await TokenStorage.getRefreshToken();
          if (refreshToken) {
            try {
              const refreshRes = await fetch(`${BACKEND_URL}/api/auth/refresh`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ refresh_token: refreshToken }),
              });
              if (refreshRes.ok) {
                const refreshData = await refreshRes.json();
                accessToken = refreshData.access_token;
                await TokenStorage.saveAuth({
                  access_token: refreshData.access_token,
                  refresh_token: refreshData.refresh_token,
                  user: refreshData.user || currentUser,
                });

                response = await fetch(
                  `${BACKEND_URL}/api/delete-art?art_id=${encodeURIComponent(artId)}`,
                  {
                    method: 'DELETE',
                    headers: {
                      Authorization: `Bearer ${accessToken}`,
                      Accept: 'application/json',
                    },
                  }
                );
              } else {
                await TokenStorage.clearAuth();
                if (onSessionExpired) onSessionExpired();
                return false;
              }
            } catch {
              await TokenStorage.clearAuth();
              if (onSessionExpired) onSessionExpired();
              return false;
            }
          }
        }

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          throw new Error(errData.detail || `Failed to delete art (${response.status})`);
        }

        // Successfully deleted: filter out art_id from local state instantly
        setCompletedArts((prev) => prev.filter((item) => item.art_id !== artId));
        setPendingArts((prev) => prev.filter((item) => item.art_id !== artId));
        setAllArts((prev) => prev.filter((item) => item.art_id !== artId));

        return true;
      } catch (err: any) {
        console.error('Failed to delete art:', err);
        setError(err.message || 'Could not delete artwork.');
        throw err;
      } finally {
        setIsDeletingId(null);
      }
    },
    [onSessionExpired]
  );

  /**
   * Converts the ArtItem into a CreatedArt ready for StringGeneration component.
   * All data (including G-code for completed arts) is already fetched from the single /api/my-arts call.
   */
  const loadArtProject = useCallback((art: ArtItem): CreatedArt => {
    return {
      art_id: art.art_id,
      user_id: art.user_id,
      art_name: art.art_name,
      lines: art.lines,
      nails: art.nails || 240,
      thread: art.thread,
      image_url: art.image_url,
      gcode: art.gcode || null,
      gcode_url: art.gcode_url || null,
      script_url: art.script_url || null,
      stringart_url: art.stringart_url || null,
      is_unlock: art.is_unlock ?? false,
      is_completed: art.is_completed ?? false,
      created_at: art.created_at,
    };
  }, []);

  // Auto-fetch on mount
  useEffect(() => {
    fetchMyArts();
  }, [fetchMyArts]);

  return {
    activeTab,
    setActiveTab,
    completedArts,
    pendingArts,
    allArts,
    isLoading,
    isRefreshing,
    isDeletingId,
    error,
    refresh: () => fetchMyArts(true),
    deleteArt,
    loadArtProject,
  };
}
