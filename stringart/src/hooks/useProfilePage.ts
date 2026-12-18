import { useState, useEffect, useCallback } from 'react';
import { TokenStorage } from '@/utils/tokenstorage';
import { BACKEND_URL } from '@/utils/config';

export interface UserProfile {
  user_id: string;
  name: string;
  email: string;
}

export interface DetailedProfile {
  user_id: string;
  name: string;
  email: string;
  registration_time: string;
  wallet?: number;
}

export function useProfilePage(onSessionExpired?: () => void) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileData, setProfileData] = useState<DetailedProfile | null>(null);

  // Load cached user from local storage on mount
  useEffect(() => {
    TokenStorage.getUser().then((savedUser) => {
      if (savedUser) {
        setUser(savedUser);
      }
    });
  }, []);

  const handleLogout = useCallback(
    async (onLogoutSuccess?: () => void) => {
      await TokenStorage.clearAuth();
      setUser(null);
      setProfileData(null);
      if (onLogoutSuccess) {
        onLogoutSuccess();
      } else if (onSessionExpired) {
        onSessionExpired();
      }
    },
    [onSessionExpired]
  );

  // Fetch profile with automatic JWT verification & silent auto-refresh on 401
  const fetchProfile = useCallback(async () => {
    setProfileLoading(true);
    setProfileError(null);

    let accessToken = await TokenStorage.getAccessToken();
    const currentUser = (await TokenStorage.getUser()) || user;

    if (!accessToken || !currentUser) {
      setProfileError('No active session found. Please log in.');
      setProfileLoading(false);
      await handleLogout();
      return;
    }

    try {
      let response = await fetch(`${BACKEND_URL}/api/profile/me`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${accessToken}`,
        },
      });

      // If access token is expired (401 Unauthorized), trigger Auto-Refresh!
      if (response.status === 401) {
        const refreshToken = await TokenStorage.getRefreshToken();

        if (!refreshToken) {
          await handleLogout();
          return;
        }

        // Call /api/auth/refresh
        const refreshResponse = await fetch(`${BACKEND_URL}/api/auth/refresh`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            user_id: currentUser.user_id,
            refresh_token: refreshToken,
          }),
        });

        if (!refreshResponse.ok) {
          await handleLogout();
          return;
        }

        const refreshData = await refreshResponse.json();

        // Save new access token
        accessToken = refreshData.access_token;
        await TokenStorage.saveAuth({
          access_token: refreshData.access_token,
          refresh_token: refreshToken,
          user: currentUser,
        });

        // Retry the original profile request with the new access token
        response = await fetch(`${BACKEND_URL}/api/profile/me`, {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
        });
      }

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson.detail || 'Failed to load profile data.');
      }

      const data: DetailedProfile = await response.json();
      setProfileData(data);
    } catch (err: any) {
      setProfileError(err.message || 'Unable to connect to backend.');
    } finally {
      setProfileLoading(false);
    }
  }, [user, handleLogout]);

  return {
    user,
    profileData,
    profileLoading,
    profileError,
    fetchProfile,
    handleLogout,
  };
}
