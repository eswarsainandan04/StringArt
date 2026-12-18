import { useState, useCallback } from 'react';
import { Platform } from 'react-native';
import { TokenStorage } from '@/utils/tokenstorage';
import { BACKEND_URL } from '@/utils/config';

export interface CreatedArt {
  art_id: string;
  user_id: string;
  art_name: string;
  lines?: number | null;
  nails?: number | null;
  thread?: string | null;
  image_url?: string | null;
  gcode?: string | null;
  gcode_url?: string | null;
  script_url?: string | null;
  stringart_url?: string | null;
  is_unlock?: boolean;
  created_at?: string | null;
  updated_at?: string | null;
  is_completed?: boolean;
}

export function useStringGeneration(onSessionExpired?: () => void) {
  const [currentArt, setCurrentArt] = useState<CreatedArt | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // String Art Tuning parameters (lines: 3500 - 5000, nails: 200 - 500)
  const [lines, setLines] = useState<number>(3500);
  const [nails, setNails] = useState<number>(240);
  const [thread, setThread] = useState<string>('0.16 mm');

  const createArt = useCallback(
    async (artName: string): Promise<CreatedArt | null> => {
      const trimmedName = artName.trim();
      if (!trimmedName) {
        setCreateError('Please enter a valid art project name.');
        return null;
      }

      setIsCreating(true);
      setCreateError(null);

      let accessToken = await TokenStorage.getAccessToken();
      const currentUser = await TokenStorage.getUser();

      if (!accessToken || !currentUser) {
        setCreateError('No active session found. Please log in.');
        setIsCreating(false);
        if (onSessionExpired) onSessionExpired();
        return null;
      }

      try {
        let response = await fetch(`${BACKEND_URL}/api/generation/create`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            art_name: trimmedName,
          }),
        });

        // Handle expired token with silent auto-refresh
        if (response.status === 401) {
          const refreshToken = await TokenStorage.getRefreshToken();
          if (!refreshToken) {
            if (onSessionExpired) onSessionExpired();
            return null;
          }

          const refreshRes = await fetch(`${BACKEND_URL}/api/auth/refresh`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              user_id: currentUser.user_id,
              refresh_token: refreshToken,
            }),
          });

          if (!refreshRes.ok) {
            await TokenStorage.clearAuth();
            if (onSessionExpired) onSessionExpired();
            return null;
          }

          const refreshData = await refreshRes.json();
          accessToken = refreshData.access_token;
          await TokenStorage.saveAuth({
            access_token: refreshData.access_token,
            refresh_token: refreshToken,
            user: currentUser,
          });

          // Retry with new access token
          response = await fetch(`${BACKEND_URL}/api/generation/create`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify({
              art_name: trimmedName,
            }),
          });
        }

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          throw new Error(errData.detail || 'Failed to create art project.');
        }

        const newArt: CreatedArt = await response.json();
        setCurrentArt(newArt);
        return newArt;
      } catch (err: any) {
        setCreateError(err.message || 'Network error while creating art.');
        return null;
      } finally {
        setIsCreating(false);
      }
    },
    [onSessionExpired]
  );

  // Upload image to backend storage and link to art_id
  const uploadArtImage = useCallback(
    async (
      artId: string,
      imageUri: string,
      filename?: string,
      mimeType?: string,
      base64Data?: string | null
    ): Promise<string | null> => {
      setIsUploading(true);
      setCreateError(null);

      let accessToken = await TokenStorage.getAccessToken();
      const currentUser = await TokenStorage.getUser();

      if (!accessToken || !currentUser) {
        const noAuthMsg = 'No active session found. Please log in.';
        setCreateError(noAuthMsg);
        setIsUploading(false);
        if (onSessionExpired) onSessionExpired();
        throw new Error(noAuthMsg);
      }

      // Build payload: prefer application/json with base64 for 100% native stability
      const headers: Record<string, string> = {
        Authorization: `Bearer ${accessToken}`,
      };

      let bodyPayload: any;
      if (base64Data) {
        headers['Content-Type'] = 'application/json';
        bodyPayload = JSON.stringify({
          art_id: artId,
          image_base64: base64Data,
          filename: filename,
        });
      } else {
        const formData = new FormData();
        formData.append('art_id', artId);
        const cleanUri =
          Platform.OS === 'android' && !imageUri.startsWith('file://') && !imageUri.startsWith('content://')
            ? `file://${imageUri}`
            : imageUri;
        formData.append('file', {
          uri: cleanUri,
          name: filename,
          type: mimeType || 'image/jpeg',
        } as any);
        bodyPayload = formData;
      }

      try {
        let response = await fetch(`${BACKEND_URL}/api/generation/image-upload`, {
          method: 'POST',
          headers,
          body: bodyPayload,
        });

        // 401 Silent Token Auto-Refresh
        if (response.status === 401) {
          const refreshToken = await TokenStorage.getRefreshToken();
          if (!refreshToken) {
            if (onSessionExpired) onSessionExpired();
            throw new Error('Session expired. Please log in again.');
          }

          const refreshRes = await fetch(`${BACKEND_URL}/api/auth/refresh`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              user_id: currentUser.user_id,
              refresh_token: refreshToken,
            }),
          });

          if (!refreshRes.ok) {
            await TokenStorage.clearAuth();
            if (onSessionExpired) onSessionExpired();
            throw new Error('Session expired. Please log in again.');
          }

          const refreshData = await refreshRes.json();
          accessToken = refreshData.access_token;
          await TokenStorage.saveAuth({
            access_token: refreshData.access_token,
            refresh_token: refreshToken,
            user: currentUser,
          });

          headers['Authorization'] = `Bearer ${accessToken}`;

          // Retry upload
          response = await fetch(`${BACKEND_URL}/api/generation/image-upload`, {
            method: 'POST',
            headers,
            body: bodyPayload,
          });
        }

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          const errMsg = errData.detail || `Server upload failed with status ${response.status}`;
          throw new Error(errMsg);
        }

        const data = await response.json();
        const uploadedUrl = data.image_url;

        // Update local currentArt state
        setCurrentArt((prev) => (prev ? { ...prev, image_url: uploadedUrl } : null));
        return uploadedUrl;
      } catch (err: any) {
        console.error('❌ Upload error:', err);
        const finalMsg = err.message || 'Failed to upload image to server.';
        setCreateError(finalMsg);
        throw new Error(finalMsg);
      } finally {
        setIsUploading(false);
      }
    },
    [onSessionExpired]
  );

  // Generate background-removed circular string art
  const [isGenerating, setIsGenerating] = useState(false);
  const [isUnlocking, setIsUnlocking] = useState(false);

  const generateArt = useCallback(
    async (params: {
      artId: string;
      lines: number;
      nails?: number;
      thread: string;
      panX: number;
      panY: number;
      scale: number;
      canvasSize: number;
      displayedWidth?: number;
      displayedHeight?: number;
    }): Promise<{
      art_id: string;
      art_name: string;
      image_url: string;
      svg_url?: string;
      lines?: number;
      nails?: number;
      thread?: string;
      gcode?: string;
      gcode_url?: string;
      script_url?: string;
      stringart_url?: string;
      is_unlock?: boolean;
      wallet?: number;
    } | null> => {
      setIsGenerating(true);
      setCreateError(null);

      let accessToken = await TokenStorage.getAccessToken();
      const currentUser = await TokenStorage.getUser();

      if (!accessToken || !currentUser) {
        const noAuthMsg = 'No active session found. Please log in.';
        setCreateError(noAuthMsg);
        setIsGenerating(false);
        if (onSessionExpired) onSessionExpired();
        throw new Error(noAuthMsg);
      }

      const payload = {
        art_id: params.artId,
        lines: params.lines,
        nails: params.nails || 240,
        thread: params.thread,
        pan_x: params.panX,
        pan_y: params.panY,
        scale: params.scale,
        canvas_size: params.canvasSize,
        displayed_width: params.displayedWidth,
        displayed_height: params.displayedHeight,
      };

      try {
        let response = await fetch(`${BACKEND_URL}/api/generation/generate`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify(payload),
        });

        // 401 Silent Token Auto-Refresh
        if (response.status === 401) {
          const refreshToken = await TokenStorage.getRefreshToken();
          if (!refreshToken) {
            if (onSessionExpired) onSessionExpired();
            throw new Error('Session expired. Please log in again.');
          }

          const refreshRes = await fetch(`${BACKEND_URL}/api/auth/refresh`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              user_id: currentUser.user_id,
              refresh_token: refreshToken,
            }),
          });

          if (!refreshRes.ok) {
            await TokenStorage.clearAuth();
            if (onSessionExpired) onSessionExpired();
            throw new Error('Session expired. Please log in again.');
          }

          const refreshData = await refreshRes.json();
          accessToken = refreshData.access_token;
          await TokenStorage.saveAuth({
            access_token: refreshData.access_token,
            refresh_token: refreshToken,
            user: currentUser,
          });

          // Retry generate
          response = await fetch(`${BACKEND_URL}/api/generation/generate`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify(payload),
          });
        }

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          const errMsg = errData.detail || `Generation failed with status ${response.status}`;
          throw new Error(errMsg);
        }

        const data = await response.json();

        // Update local currentArt state
        setCurrentArt((prev) => ({
          ...(prev || {
            art_id: data.art_id || params.artId,
            art_name: data.art_name || '',
            user_id: currentUser.user_id,
          }),
          image_url: data.image_url,
          lines: data.lines ?? params.lines,
          thread: data.thread ?? params.thread,
          gcode_url: data.gcode_url || prev?.gcode_url,
          gcode: data.gcode || prev?.gcode,
          script_url: data.script_url || prev?.script_url,
          is_unlock: false,
          is_completed: false,
        }));

        return data;
      } catch (err: any) {
        console.error('❌ Generation error:', err);
        const finalMsg = err.message || 'Failed to generate string art.';
        setCreateError(finalMsg);
        throw new Error(finalMsg);
      } finally {
        setIsGenerating(false);
      }
    },
    [onSessionExpired]
  );

  const resetArt = useCallback(
    async (artId: string): Promise<{
      art_id: string;
      image_url: string | null;
      deleted_canvas_files?: string[];
      deleted_gcode_files?: string[];
    } | null> => {
      let accessToken = await TokenStorage.getAccessToken();
      const currentUser = await TokenStorage.getUser();

      if (!accessToken || !currentUser) {
        if (onSessionExpired) onSessionExpired();
        throw new Error('No active session found. Please log in.');
      }

      try {
        let response = await fetch(`${BACKEND_URL}/api/generation/reset`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ art_id: artId }),
        });

        // 401 Silent Token Auto-Refresh
        if (response.status === 401) {
          const refreshToken = await TokenStorage.getRefreshToken();
          if (!refreshToken) {
            if (onSessionExpired) onSessionExpired();
            throw new Error('Session expired. Please log in again.');
          }

          const refreshRes = await fetch(`${BACKEND_URL}/api/auth/refresh`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              user_id: currentUser.user_id,
              refresh_token: refreshToken,
            }),
          });

          if (!refreshRes.ok) {
            await TokenStorage.clearAuth();
            if (onSessionExpired) onSessionExpired();
            throw new Error('Session expired. Please log in again.');
          }

          const refreshData = await refreshRes.json();
          accessToken = refreshData.access_token;
          await TokenStorage.saveAuth({
            access_token: refreshData.access_token,
            refresh_token: refreshToken,
            user: currentUser,
          });

          response = await fetch(`${BACKEND_URL}/api/generation/reset`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify({ art_id: artId }),
          });
        }

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          throw new Error(errData.detail || `Reset failed with status ${response.status}`);
        }

        const data = await response.json();

        // Update local currentArt state with restored original photo URL
        setCurrentArt((prev) =>
          prev
            ? {
                ...prev,
                image_url: data.image_url,
              }
            : null
        );

        return data;
      } catch (err: any) {
        console.error('❌ Reset error:', err);
        throw err;
      }
    },
    [onSessionExpired]
  );

  const regenerateArt = useCallback(
    async (params: {
      artId: string;
      lines: number;
      nails?: number;
    }): Promise<{
      art_id: string;
      art_name: string;
      image_url: string;
      lines?: number;
      nails?: number;
      thread?: string;
      gcode?: string;
      gcode_url?: string;
      script_url?: string;
      stringart_url?: string;
      is_unlock?: boolean;
      wallet?: number;
    } | null> => {
      setIsGenerating(true);
      setCreateError(null);

      let accessToken = await TokenStorage.getAccessToken();
      const currentUser = await TokenStorage.getUser();

      if (!accessToken || !currentUser) {
        const noAuthMsg = 'No active session found. Please log in.';
        setCreateError(noAuthMsg);
        setIsGenerating(false);
        if (onSessionExpired) onSessionExpired();
        throw new Error(noAuthMsg);
      }

      const payload: any = {
        art_id: params.artId,
        lines: params.lines,
      };
      if (params.nails) {
        payload.nails = params.nails;
      }

      try {
        let response = await fetch(`${BACKEND_URL}/api/generation/regenerate`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify(payload),
        });

        // 401 Silent Token Auto-Refresh
        if (response.status === 401) {
          const refreshToken = await TokenStorage.getRefreshToken();
          if (!refreshToken) {
            if (onSessionExpired) onSessionExpired();
            throw new Error('Session expired. Please log in again.');
          }

          const refreshRes = await fetch(`${BACKEND_URL}/api/auth/refresh`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              user_id: currentUser.user_id,
              refresh_token: refreshToken,
            }),
          });

          if (!refreshRes.ok) {
            await TokenStorage.clearAuth();
            if (onSessionExpired) onSessionExpired();
            throw new Error('Session expired. Please log in again.');
          }

          const refreshData = await refreshRes.json();
          accessToken = refreshData.access_token;
          await TokenStorage.saveAuth({
            access_token: refreshData.access_token,
            refresh_token: refreshToken,
            user: currentUser,
          });

          // Retry regenerate
          response = await fetch(`${BACKEND_URL}/api/generation/regenerate`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify(payload),
          });
        }

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          const errMsg = errData.detail || `Regeneration failed with status ${response.status}`;
          throw new Error(errMsg);
        }

        const data = await response.json();

        // Update local currentArt state
        setCurrentArt((prev) => ({
          ...(prev || {
            art_id: data.art_id || params.artId,
            art_name: data.art_name || '',
            user_id: currentUser.user_id,
          }),
          image_url: data.image_url,
          lines: data.lines ?? params.lines,
          nails: data.nails ?? params.nails ?? prev?.nails,
          thread: data.thread || prev?.thread,
          gcode_url: data.gcode_url || prev?.gcode_url,
          gcode: data.gcode || prev?.gcode,
          script_url: data.script_url || prev?.script_url,
          stringart_url: data.stringart_url || prev?.stringart_url,
          is_unlock: data.is_unlock !== undefined ? data.is_unlock : prev?.is_unlock,
        }));

        return data;
      } catch (err: any) {
        console.error('❌ Regeneration error:', err);
        const finalMsg = err.message || 'Failed to regenerate string art.';
        setCreateError(finalMsg);
        throw new Error(finalMsg);
      } finally {
        setIsGenerating(false);
      }
    },
    [onSessionExpired]
  );

  const unlockArt = useCallback(
    async (artId: string): Promise<{
      art_id: string;
      art_name: string;
      image_url: string;
      lines?: number;
      nails?: number;
      thread?: string;
      gcode?: string;
      gcode_url?: string;
      script_url?: string;
      stringart_url?: string;
      is_unlock: boolean;
      wallet: number;
    } | null> => {
      setIsUnlocking(true);
      setCreateError(null);

      let accessToken = await TokenStorage.getAccessToken();
      const currentUser = await TokenStorage.getUser();

      if (!accessToken || !currentUser) {
        if (onSessionExpired) onSessionExpired();
        throw new Error('No active session found. Please log in.');
      }

      try {
        let response = await fetch(`${BACKEND_URL}/api/generation/unlock`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ art_id: artId }),
        });

        // 401 Silent Token Auto-Refresh
        if (response.status === 401) {
          const refreshToken = await TokenStorage.getRefreshToken();
          if (!refreshToken) {
            if (onSessionExpired) onSessionExpired();
            throw new Error('Session expired. Please log in again.');
          }

          const refreshRes = await fetch(`${BACKEND_URL}/api/auth/refresh`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              user_id: currentUser.user_id,
              refresh_token: refreshToken,
            }),
          });

          if (!refreshRes.ok) {
            await TokenStorage.clearAuth();
            if (onSessionExpired) onSessionExpired();
            throw new Error('Session expired. Please log in again.');
          }

          const refreshData = await refreshRes.json();
          accessToken = refreshData.access_token;
          await TokenStorage.saveAuth({
            access_token: refreshData.access_token,
            refresh_token: refreshToken,
            user: currentUser,
          });

          response = await fetch(`${BACKEND_URL}/api/generation/unlock`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify({ art_id: artId }),
          });
        }

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          const errMsg = errData.detail || `Unlock failed with status ${response.status}`;
          throw new Error(errMsg);
        }

        const data = await response.json();

        // Update local currentArt state
        setCurrentArt((prev) => ({
          ...(prev || {
            art_id: data.art_id || artId,
            art_name: data.art_name || '',
            user_id: currentUser.user_id,
          }),
          image_url: data.image_url,
          lines: data.lines,
          thread: data.thread,
          gcode_url: data.gcode_url,
          gcode: data.gcode,
          script_url: data.script_url,
          stringart_url: data.stringart_url || null,
          is_unlock: true,
          is_completed: true,
        }));

        return data;
      } catch (err: any) {
        console.error('❌ Unlock error:', err);
        const finalMsg = err.message || 'Failed to unlock art project.';
        setCreateError(finalMsg);
        throw new Error(finalMsg);
      } finally {
        setIsUnlocking(false);
      }
    },
    [onSessionExpired]
  );

  return {
    currentArt,
    setCurrentArt,
    isCreating,
    isUploading,
    isGenerating,
    isUnlocking,
    createError,
    setCreateError,
    lines,
    setLines,
    nails,
    setNails,
    thread,
    setThread,
    createArt,
    uploadArtImage,
    generateArt,
    regenerateArt,
    resetArt,
    unlockArt,
  };
}

