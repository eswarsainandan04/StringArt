import { useState, useEffect, useCallback } from 'react';
import { Platform, Alert } from 'react-native';
import * as Linking from 'expo-linking';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { CreatedArt } from '@/hooks/useStringGeneration';
import { BACKEND_URL } from '@/utils/config';

export interface ScriptMetadata {
  artName: string;
  fileSizeText: string;
  fileSizeBytes: number;
  totalSteps: number;
  pdfUrl: string;
  viewerUrl: string;
  isLoading: boolean;
  isDownloading: boolean;
  error: string | null;
  downloadPdf: (customFileName?: string) => Promise<void>;
  refreshMetadata: () => Promise<void>;
}

export function useScriptView(art: CreatedArt): ScriptMetadata {
  const [fileSizeText, setFileSizeText] = useState<string>('~250 KB');
  const [fileSizeBytes, setFileSizeBytes] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isDownloading, setIsDownloading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // 1. Resolve full PDF URL: http://<backend_url>/storage/scripts/<user_id>/<art_id>.pdf
  const pdfUrl =
    art.script_url && (art.script_url.startsWith('http://') || art.script_url.startsWith('https://'))
      ? art.script_url
      : art.script_url
      ? `${BACKEND_URL}${art.script_url}`
      : `${BACKEND_URL}/storage/scripts/${art.user_id}/${art.art_id}.pdf`;

  // 2. Offline local PDF.js HTML5 viewer URL (cache-busted to ensure fresh UI)
  const viewerUrl = `${BACKEND_URL}/viewer/viewer.html?file=${encodeURIComponent(pdfUrl)}&_v=2`;

  const totalSteps = art.lines || 3500;
  const artName = art.art_name || 'String Art Project';

  const formatBytes = (bytes: number): string => {
    if (bytes <= 0) return '~250 KB';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  // 3. Fetch remote file size using standard HTTP (HEAD with fallback to Range: bytes=0-0)
  const fetchMetadata = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      // Step 1: Attempt lightweight standard HTTP HEAD
      let response = await fetch(pdfUrl, { method: 'HEAD' }).catch(() => null);

      // Step 2: If HEAD is unsupported/disallowed by the storage server, fall back to standard 1-byte Range request
      if (!response || !response.ok) {
        response = await fetch(pdfUrl, {
          method: 'GET',
          headers: { Range: 'bytes=0-0' },
        }).catch(() => null);
      }

      if (response && (response.ok || response.status === 206)) {
        const contentRange = response.headers.get('content-range');
        const contentLength = response.headers.get('content-length');
        let bytes = 0;
        if (contentRange) {
          const match = contentRange.match(/\/(\d+)/);
          if (match && match[1]) {
            bytes = parseInt(match[1], 10);
          }
        } else if (contentLength) {
          bytes = parseInt(contentLength, 10);
        }
        if (!isNaN(bytes) && bytes > 0) {
          setFileSizeBytes(bytes);
          setFileSizeText(formatBytes(bytes));
        }
      }
    } catch (err: any) {
      console.log('[ScriptView] Metadata fetch notice:', err.message);
    } finally {
      setIsLoading(false);
    }
  }, [pdfUrl]);

  useEffect(() => {
    fetchMetadata();
  }, [fetchMetadata]);

  // 4. Download handler: Saves directly to Android device storage via SAF folder picker
  const downloadPdf = useCallback(async (customFileName?: string) => {
    setIsDownloading(true);
    try {
      const rawName = (customFileName && customFileName.trim()) ? customFileName.trim() : artName;
      const sanitizedName = rawName
        .replace(/\.pdf$/i, '')
        .replace(/[/\\?%*:|"<>]/g, '_')
        .trim();
      const filename = `${sanitizedName || 'instructions'}.pdf`;

      if (Platform.OS === 'web') {
        // Web: trigger direct browser download with custom filename
        if (typeof document !== 'undefined') {
          const link = document.createElement('a');
          link.href = pdfUrl;
          link.download = filename;
          link.target = '_blank';
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
        } else {
          await Linking.openURL(pdfUrl);
        }
      } else if (Platform.OS === 'android') {
        // Android: Download to temp cache, then let user pick folder in system file explorer
        const tempUri = `${FileSystem.cacheDirectory || FileSystem.documentDirectory}${filename}`;
        const downloadResult = await FileSystem.downloadAsync(pdfUrl, tempUri);

        if (downloadResult.status !== 200) {
          throw new Error(`Failed to download file (HTTP ${downloadResult.status})`);
        }

        let safAttempted = false;
        try {
          const { StorageAccessFramework } = FileSystem;
          if (StorageAccessFramework) {
            safAttempted = true;
            // Prompts user to pick local device folder (Downloads, Documents, etc.) in file explorer
            const permissions = await StorageAccessFramework.requestDirectoryPermissionsAsync();
            if (permissions.granted) {
              const base64Data = await FileSystem.readAsStringAsync(tempUri, {
                encoding: FileSystem.EncodingType.Base64,
              });
              const newFileUri = await StorageAccessFramework.createFileAsync(
                permissions.directoryUri,
                filename,
                'application/pdf'
              );
              await FileSystem.writeAsStringAsync(newFileUri, base64Data, {
                encoding: FileSystem.EncodingType.Base64,
              });
              Alert.alert(
                'Saved Successfully! 🎉',
                `"${filename}" has been saved to your selected folder.`,
                [{ text: 'OK' }]
              );
            }
          }
        } catch (safErr: any) {
          console.log('[SAF] Notice on direct storage save:', safErr?.message);
          // If SAF is unsupported on device, fall back to native sharing dialog
          const isShareAvailable = await Sharing.isAvailableAsync();
          if (isShareAvailable) {
            await Sharing.shareAsync(tempUri, {
              mimeType: 'application/pdf',
              dialogTitle: `Save ${filename}`,
            });
          }
        }

        if (!safAttempted) {
          const isShareAvailable = await Sharing.isAvailableAsync();
          if (isShareAvailable) {
            await Sharing.shareAsync(tempUri, {
              mimeType: 'application/pdf',
              dialogTitle: `Save ${filename}`,
            });
          }
        }
      } else {
        // iOS: Native share sheet / "Save to Files"
        const localUri = `${FileSystem.documentDirectory || FileSystem.cacheDirectory}${filename}`;
        const downloadResult = await FileSystem.downloadAsync(pdfUrl, localUri);

        if (downloadResult.status !== 200) {
          throw new Error(`Failed to download file (HTTP ${downloadResult.status})`);
        }

        const isShareAvailable = await Sharing.isAvailableAsync();
        if (isShareAvailable) {
          await Sharing.shareAsync(downloadResult.uri, {
            mimeType: 'application/pdf',
            dialogTitle: `Save ${filename}`,
            UTI: 'com.adobe.pdf',
          });
        }
      }
    } catch (err: any) {
      console.error('Download error:', err);
      try {
        await Linking.openURL(pdfUrl);
      } catch {
        Alert.alert('Download Failed', err.message || 'Could not download PDF.');
      }
    } finally {
      setIsDownloading(false);
    }
  }, [pdfUrl, artName]);

  return {
    artName,
    fileSizeText,
    fileSizeBytes,
    totalSteps,
    pdfUrl,
    viewerUrl,
    isLoading,
    isDownloading,
    error,
    downloadPdf,
    refreshMetadata: fetchMetadata,
  };
}
