import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  Platform,
  StatusBar as RNStatusBar,
  Dimensions,
  useWindowDimensions,
  Image,
  Animated,
  PanResponder,
  ActivityIndicator,
  Modal,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as ImagePicker from 'expo-image-picker';
import {
  ArrowLeft,
  Home,
  Sparkles,
  Palette,
  Image as ImageIcon,
  Play,
  Pause,
  Square,
  RotateCcw,
  Move,
  Minus,
  Plus,
  X,
  FileText,
  Mic,
  CheckCircle2,
  Coins,
  Info,
  ImagePlus,
  ChevronLeft,
} from 'lucide-react-native';
import { Colors, Shadows } from '@/constants/theme';
import { CreatedArt, useStringGeneration } from '@/hooks/useStringGeneration';
import { useWallet } from '@/hooks/useWallet';
import { BACKEND_URL } from '@/utils/config';
import { StringAnimationCanvas, StringAnimationHandle } from './StringAnimationCanvas';
import ScriptsView from './scripts';
import VoiceAssistantView from './voice';

const INSTRUCTION_SINGLE_IMG = require('../../../assets/images/instruction.png');
const INSTRUCTION_MULTI_IMG = require('../../../assets/images/instruction2.png');
const GOOGLE_LOGO_IMG = require('../../../assets/images/google.jpg');
const CHATGPT_LOGO_IMG = require('../../../assets/images/chatgpt.png');
const SLIDE2_IMG = require('../../../assets/images/slide2.png');

/**
 * Safely appends a cache-buster query parameter to image URLs.
 * NOTE: S3 Presigned URLs already contain fresh cryptographic signatures (X-Amz-Signature).
 * Appending extra query params to presigned URLs invalidates the HMAC signature (causing HTTP 400/403).
 */
const safeCacheBustUrl = (url: string | null | undefined): string | null => {
  if (!url) return null;
  if (url.includes('X-Amz-') || url.includes('Signature=') || url.includes('sig=')) {
    return url;
  }
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}t=${Date.now()}`;
};

interface StringGenerationProps {
  art: CreatedArt;
  onBack: () => void;
  onNavigateBilling?: () => void;
  onSessionExpired?: () => void;
}

interface LinesSliderProps {
  value: number;
  onChange: (val: number) => void;
  label?: string;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
}

const LinesSlider: React.FC<LinesSliderProps> = ({
  value,
  onChange,
  label = 'Lines',
  min = 3500,
  max = 5000,
  step = 100,
  disabled = false,
}) => {
  const trackRef = useRef<any>(null);
  const trackWidth = useRef<number>(200);
  const trackPageX = useRef<number>(0);

  const updateFromPageX = (pageX: number) => {
    const width = trackWidth.current;
    if (width <= 0) return;
    const relX = Math.max(0, Math.min(width, pageX - trackPageX.current));
    const ratio = relX / width;
    const rawVal = min + ratio * (max - min);
    const stepped = Math.round(rawVal / step) * step;
    const clamped = Math.max(min, Math.min(max, stepped));
    onChange(clamped);
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !disabled,
      onMoveShouldSetPanResponder: () => !disabled,
      onPanResponderGrant: (evt) => {
        trackRef.current?.measure((_x: number, _y: number, width: number, _height: number, pageX: number) => {
          if (width > 0) trackWidth.current = width;
          if (pageX > 0) trackPageX.current = pageX;
          updateFromPageX(evt.nativeEvent.pageX);
        });
      },
      onPanResponderMove: (evt) => {
        updateFromPageX(evt.nativeEvent.pageX);
      },
      onPanResponderRelease: (evt) => {
        updateFromPageX(evt.nativeEvent.pageX);
      },
    })
  ).current;

  const pct = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));

  return (
    <View style={sliderStyles.container}>
      <Text style={sliderStyles.label}>{label}</Text>
      <View
        ref={trackRef}
        style={sliderStyles.trackWrapper}
        onLayout={(e) => {
          const w = e.nativeEvent.layout.width;
          if (w > 0) trackWidth.current = w;
          trackRef.current?.measure((_x: number, _y: number, width: number, _height: number, pageX: number) => {
            if (width > 0) trackWidth.current = width;
            if (pageX > 0) trackPageX.current = pageX;
          });
        }}
        {...panResponder.panHandlers}
      >
        <View style={sliderStyles.rail} pointerEvents="none" />
        <View style={[sliderStyles.progress, { width: `${pct}%` }]} pointerEvents="none" />
        <View style={[sliderStyles.thumb, { left: `${pct}%` }]} pointerEvents="none">
          <View style={sliderStyles.thumbDot} />
        </View>
      </View>
      <View style={sliderStyles.valueBox}>
        <Text style={sliderStyles.valueText}>{value}</Text>
      </View>
    </View>
  );
};

const sliderStyles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    paddingVertical: 4,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1C1917',
    width: 48,
    letterSpacing: 0.3,
  },
  trackWrapper: {
    flex: 1,
    height: 38,
    justifyContent: 'center',
    marginHorizontal: 8,
    position: 'relative',
  },
  rail: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#EAE5DC',
    width: '100%',
  },
  progress: {
    position: 'absolute',
    left: 0,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#1C1917',
  },
  thumb: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 2.5,
    borderColor: '#1C1917',
    marginLeft: -12,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.2,
        shadowRadius: 3,
      },
      android: {
        elevation: 3,
      },
      web: {
        boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
      },
    }),
  },
  thumbDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#1C1917',
  },
  valueBox: {
    minWidth: 54,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 9,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E8E2D8',
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#1C1917',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.04,
        shadowRadius: 2,
      },
      android: {
        elevation: 1,
      },
      web: {
        boxShadow: '0 1px 3px rgba(28,25,23,0.05)',
      },
    }),
  },
  valueText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1C1917',
    fontVariant: ['tabular-nums'],
  },
});

export default function StringGeneration({
  art,
  onBack,
  onNavigateBilling,
  onSessionExpired,
}: StringGenerationProps) {
  const insets = useSafeAreaInsets();
  const { wallet, refreshWallet, deductOneCredit, setWallet } = useWallet();
  const {
    lines,
    setLines,
    nails,
    setNails,
    thread,
    setThread,
    uploadArtImage,
    isUploading,
    isGenerating,
    generateArt,
    regenerateArt,
    resetArt,
    unlockArt,
    isUnlocking,
    currentArt,
  } = useStringGeneration(onSessionExpired);

  const [showScriptsView, setShowScriptsView] = useState<boolean>(false);
  const [showVoiceView, setShowVoiceView] = useState<boolean>(false);
  const [isUnlocked, setIsUnlocked] = useState<boolean>(Boolean(art.is_unlock));
  const [renderKey, setRenderKey] = useState<number>(0);
  const [isImageLoading, setIsImageLoading] = useState<boolean>(false);

  // Sync unlock status when art changes
  useEffect(() => {
    if (art.is_unlock !== undefined) {
      setIsUnlocked(Boolean(art.is_unlock));
    }
  }, [art.is_unlock]);

  // Sync lines & thread & existing gcode from art if previously saved/completed
  useEffect(() => {
    if (art.lines) setLines(art.lines);
    if (art.nails) setNails(art.nails);
    if (art.thread) setThread(art.thread);
    if (art.script_url) setScriptUrl(art.script_url);
    if (art.gcode) {
      setGcodeContent(art.gcode);
      setGcodeUrl(art.gcode_url || null);
      setIsAnimComplete(true);
      setIsStringAnimating(false);
      setAnimProgress({
        current: art.lines || 3500,
        total: art.lines || 3500,
        pct: 100,
      });
    } else if (art.gcode_url) {
      setGcodeUrl(art.gcode_url);
      fetch(art.gcode_url)
        .then((r) => r.text())
        .then((txt) => {
          if (txt && !txt.startsWith('<')) {
            setGcodeContent(txt);
            setIsAnimComplete(true);
            setIsStringAnimating(false);
            setAnimProgress({
              current: art.lines || 3500,
              total: art.lines || 3500,
              pct: 100,
            });
          }
        })
        .catch(() => {});
    }
  }, [art.art_id, art.lines, art.nails, art.thread, art.script_url, art.gcode, art.gcode_url, setLines, setNails, setThread]);

  const [isRegenerateModalOpen, setIsRegenerateModalOpen] = useState(false);
  const [popupLines, setPopupLines] = useState<number>(lines);
  const [popupNails, setPopupNails] = useState<number>(art.nails || 240);
  const [isInstructionsModalOpen, setIsInstructionsModalOpen] = useState(false);
  const [activeInstructionSlide, setActiveInstructionSlide] = useState<number>(0);
  const instructionScrollRef = useRef<any>(null);
  const [modalCardWidth, setModalCardWidth] = useState<number>(380);

  // Image display state
  const [localImageUri, setLocalImageUri] = useState<string | null>(null);
  const [originalLocalUri, setOriginalLocalUri] = useState<string | null>(null);
  const [uploadedImageUrl, setUploadedImageUrl] = useState<string | null>(art.image_url || null);
  const [imageAspect, setImageAspect] = useState<number | null>(null);

  // String Art Animation, G-Code & Instructions PDF State
  const [scriptUrl, setScriptUrl] = useState<string | null>(art.script_url || null);
  const [stringartUrl, setStringartUrl] = useState<string | null>(art.stringart_url || null);
  const [gcodeContent, setGcodeContent] = useState<string | null>(null);
  const [gcodeUrl, setGcodeUrl] = useState<string | null>(null);
  const [isStringAnimating, setIsStringAnimating] = useState<boolean>(false);
  const [isAnimPaused, setIsAnimPaused] = useState<boolean>(false);
  const [isAnimComplete, setIsAnimComplete] = useState<boolean>(false);
  const [animProgress, setAnimProgress] = useState<{ current: number; total: number; pct: number }>({
    current: 0,
    total: 3500,
    pct: 0,
  });
  const stringAnimRef = useRef<StringAnimationHandle>(null);

  // Sync stringartUrl when art changes
  useEffect(() => {
    if (art.stringart_url) setStringartUrl(art.stringart_url);
  }, [art.stringart_url]);

  // Check if string art has been generated (determines State 1 vs State 2)
  const isGenerated = Boolean(
    gcodeContent ||
    isStringAnimating ||
    isAnimComplete ||
    (uploadedImageUrl && uploadedImageUrl.includes('/canvas/'))
  );

  // Position & Zoom scale animated values
  const pan = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const scale = useRef(new Animated.Value(1)).current;
  const scaleValue = useRef(1);
  const [zoomPercentage, setZoomPercentage] = useState(100);
  const [isInteracting, setIsInteracting] = useState(false);
  const canInteractRef = useRef(true);

  // Sync scaleValue ref and zoomPercentage state with Animated.Value
  useEffect(() => {
    const listenerId = scale.addListener((v) => {
      scaleValue.current = v.value;
      setZoomPercentage(Math.round(v.value * 100));
    });
    return () => {
      scale.removeListener(listenerId);
    };
  }, [scale]);

  // Fetch aspect ratio for remote or initial image
  useEffect(() => {
    const activeUri = localImageUri || (uploadedImageUrl
      ? uploadedImageUrl.startsWith('http://') || uploadedImageUrl.startsWith('https://')
        ? uploadedImageUrl
        : `${BACKEND_URL}${uploadedImageUrl}`
      : null);

    if (activeUri) {
      Image.getSize(
        activeUri,
        (w, h) => {
          if (w > 0 && h > 0) {
            setImageAspect(w / h);
          }
        },
        () => { }
      );
    }
  }, [localImageUri, uploadedImageUrl]);

  // Two-finger pinch distance tracking
  const initialDistance = useRef<number | null>(null);
  const initialScale = useRef<number>(1);

  // PanResponder handling both 1-finger drag and 2-finger touch pinch zoom
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => canInteractRef.current,
      onMoveShouldSetPanResponder: () => canInteractRef.current,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (evt) => {
        setIsInteracting(true);
        scale.stopAnimation();
        pan.stopAnimation();
        const touches = evt.nativeEvent.touches;
        if (touches && touches.length >= 2) {
          const t1 = touches[0];
          const t2 = touches[1];
          initialDistance.current = Math.hypot(t1.pageX - t2.pageX, t1.pageY - t2.pageY);
          initialScale.current = scaleValue.current;
        } else {
          initialDistance.current = null;
          pan.setOffset({
            x: (pan.x as any)._value,
            y: (pan.y as any)._value,
          });
          pan.setValue({ x: 0, y: 0 });
        }
      },
      onPanResponderMove: (evt, gestureState) => {
        const touches = evt.nativeEvent.touches;
        if (touches && touches.length >= 2) {
          // Dynamic 2-finger pinch zoom calculation
          const t1 = touches[0];
          const t2 = touches[1];
          const currentDist = Math.hypot(t1.pageX - t2.pageX, t1.pageY - t2.pageY);

          if (!initialDistance.current || initialDistance.current <= 0) {
            // Second finger touched down: lock current distance as new baseline
            initialDistance.current = currentDist;
            initialScale.current = scaleValue.current;
          } else {
            const factor = currentDist / initialDistance.current;
            // Smooth zoom bounds: 0.35x up to 4.5x
            const newScale = Math.max(0.35, Math.min(4.5, initialScale.current * factor));
            scale.setValue(newScale);
            scaleValue.current = newScale;
            initialScale.current = newScale;
            setZoomPercentage(Math.round(newScale * 100));
          }
        } else if (touches && touches.length === 1) {
          if (initialDistance.current !== null) {
            initialDistance.current = null;
          }
          // Smooth 1-finger free pan movement
          pan.x.setValue(gestureState.dx);
          pan.y.setValue(gestureState.dy);
        }
      },
      onPanResponderRelease: () => {
        setIsInteracting(false);
        initialDistance.current = null;
        pan.flattenOffset();
      },
      onPanResponderTerminate: () => {
        setIsInteracting(false);
        initialDistance.current = null;
        pan.flattenOffset();
      },
    })
  ).current;

  const { width: windowWidth, height: windowHeight } = useWindowDimensions();

  const topPadding = Math.max(
    insets.top,
    Platform.OS === 'android' ? (RNStatusBar.currentHeight || 24) : 0
  ) + 6;

  // Responsive clearance: sits neatly above Android [] O < navigation bar (12px),
  // or adapts to edge-to-edge gesture navigation bar & iOS home indicator
  const bottomPadding = insets.bottom > 0 ? insets.bottom + 8 : 12;

  // Dynamic hoop sizing: ensures circular frame is centered and as large as possible
  // while comfortably fitting on ANY screen height/width between top controls and bottom action buttons
  const reservedHeight = topPadding + bottomPadding + (isGenerated ? 230 : 250);
  const availableCenterHeight = Math.max(240, windowHeight - reservedHeight);
  const hoopSize = Math.round(
    Math.min(
      windowWidth - 36,
      availableCenterHeight,
      350
    )
  );
  const canvasSize = hoopSize - 20;

  // Range: 3500 - 5000 with interval of 100
  const handleLinesChange = (delta: number) => {
    setLines((prev) => Math.max(3500, Math.min(5000, prev + delta)));
  };

  // Open photo instructions modal when user clicks Gallery button
  const handleOpenInstructionsModal = () => {
    setActiveInstructionSlide(0);
    setIsInstructionsModalOpen(true);
    setTimeout(() => {
      instructionScrollRef.current?.scrollTo({ x: 0, animated: false });
    }, 50);
  };

  const goToInstructionSlide = (slideIndex: number) => {
    setActiveInstructionSlide(slideIndex);
    const contentWidth = Math.max(280, modalCardWidth - 28);
    instructionScrollRef.current?.scrollTo({
      x: slideIndex * contentWidth,
      animated: true,
    });
  };

  // Called when user agrees to instructions inside modal
  const handleChoosePhoto = () => {
    setIsInstructionsModalOpen(false);
    setTimeout(() => {
      handleGallery();
    }, 120);
  };

  // Select image from local device files and upload to backend storage
  const handleGallery = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          'Photo Permission Needed',
          'Please grant access to your photo library to select an image for string art.'
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.85,
        base64: true, // Enables bulletproof binary transmission
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const asset = result.assets[0];

        // 1. Immediately show local image on canvas for responsive feedback
        setLocalImageUri(asset.uri);
        setOriginalLocalUri(asset.uri);
        if (asset.width && asset.height) {
          setImageAspect(asset.width / asset.height);
        }

        // 2. Reset drag pan coordinates & zoom to 100%
        scale.stopAnimation();
        pan.stopAnimation();
        pan.setValue({ x: 0, y: 0 });
        pan.setOffset({ x: 0, y: 0 });
        scale.setValue(1);
        scaleValue.current = 1;
        initialScale.current = 1;
        initialDistance.current = null;
        setZoomPercentage(100);

        // 3. Resolve clean filename & extension
        let ext = 'jpg';
        if (asset.fileName && asset.fileName.includes('.')) {
          ext = asset.fileName.split('.').pop()?.toLowerCase() || 'jpg';
        } else if (asset.mimeType) {
          ext = asset.mimeType.split('/')[1]?.toLowerCase() || 'jpg';
        } else if (asset.uri && asset.uri.includes('.')) {
          ext = asset.uri.split('.').pop()?.toLowerCase() || 'jpg';
        }
        if (ext === 'jpeg') ext = 'jpg';

        const filename = asset.fileName || `portrait_${Date.now()}.${ext}`;
        const mimeType = asset.mimeType || (ext === 'png' ? 'image/png' : 'image/jpeg');

        // 4. Upload to backend: storage/user_id/art_id/shortened_uuid.ext
        const serverPath = await uploadArtImage(
          art.art_id,
          asset.uri,
          filename,
          mimeType,
          asset.base64
        );

        if (serverPath) {
          setUploadedImageUrl(serverPath);
          Alert.alert(
            '✅ Upload Complete',
            'your image saved in arts'
          );
        }
      }
    } catch (err: any) {
      console.error('Gallery / Upload error:', err);
      Alert.alert(
        'Upload Failed',
        err.message || 'Could not upload image to server storage. Please check connection and try again.'
      );
    }
  };

  const handleGenerate = async () => {
    if (!displayImageUri) {
      Alert.alert('Select Image First', 'Please tap "Gallery" to upload an image before generating!');
      return;
    }

    try {
      const currentPanX = (pan.x as any)._value || 0;
      const currentPanY = (pan.y as any)._value || 0;
      const currentScale = scaleValue.current || 1;

      const result = await generateArt({
        artId: art.art_id,
        lines,
        nails,
        thread,
        panX: currentPanX,
        panY: currentPanY,
        scale: currentScale,
        canvasSize,
        displayedWidth: imgWidth,
        displayedHeight: imgHeight,
      });

      if (result) {
        setIsUnlocked(false);

        if (result.image_url) {
          const freshUrl = safeCacheBustUrl(result.image_url);
          if (freshUrl) setUploadedImageUrl(freshUrl);
        }

        if (result.script_url) {
          setScriptUrl(result.script_url);
        }

        // At the last step, animate the string art into the UI using the generated G-Code
        if (result.gcode) {
          setGcodeContent(result.gcode);
          setGcodeUrl(result.gcode_url || null);
          setIsStringAnimating(true);
          setIsAnimPaused(false);
          setIsAnimComplete(false);
          setAnimProgress({ current: 0, total: lines, pct: 0 });
        }

        // Center position & reset zoom for string art display
        pan.setValue({ x: 0, y: 0 });
        pan.setOffset({ x: 0, y: 0 });
        scale.setValue(1);
      }
    } catch (err: any) {
      console.error('Generation error:', err);
      Alert.alert(
        'Generation Failed',
        err.message || 'Could not process string art. Please check connection and try again.'
      );
    }
  };

  const handleUnlock = async () => {
    // Check wallet credits before unlocking (1 credit required)
    if (wallet !== null && wallet < 1) {
      Alert.alert(
        'Insufficient Credits',
        'You need at least 1 credit to unlock this string art project. Please recharge your wallet to continue.',
        [
          { text: 'Cancel', style: 'cancel' },
          ...(onNavigateBilling
            ? [{ text: 'Buy Credits', onPress: onNavigateBilling }]
            : []),
        ]
      );
      return;
    }

    try {
      const result = await unlockArt(art.art_id);
      if (result) {
        setIsUnlocked(true);
        if (result.stringart_url) {
          setStringartUrl(result.stringart_url);
        }
        if (typeof result.wallet === 'number') {
          setWallet(result.wallet);
        } else {
          deductOneCredit();
        }
        if (result.script_url) {
          setScriptUrl(result.script_url);
        }
        Alert.alert(
          '🎉 Project Unlocked!',
          'Your string art is now unlocked. You have full access to Instructions and Voice Assistant!'
        );
      }
    } catch (err: any) {
      console.error('Unlock error:', err);
      const isInsufficient =
        err?.message?.toLowerCase().includes('insufficient') ||
        err?.message?.toLowerCase().includes('credit') ||
        err?.message?.includes('402');

      if (isInsufficient) {
        Alert.alert(
          'Insufficient Credits',
          'You need at least 1 credit to unlock this string art project. Please recharge your wallet to continue.',
          [
            { text: 'Cancel', style: 'cancel' },
            ...(onNavigateBilling
              ? [{ text: 'Buy Credits', onPress: onNavigateBilling }]
              : []),
          ]
        );
      } else {
        Alert.alert(
          'Unlock Failed',
          err.message || 'Could not unlock string art. Please check connection and try again.'
        );
      }
    }
  };

  const handleRegenerateWithLines = async (linesToUse: number, nailsToUse?: number) => {
    try {
      const nailsVal = nailsToUse || nails || 240;
      const result = await regenerateArt({
        artId: art.art_id,
        lines: linesToUse,
        nails: nailsVal,
      });

      if (result) {
        if (result.image_url) {
          const freshUrl = safeCacheBustUrl(result.image_url);
          if (freshUrl) setUploadedImageUrl(freshUrl);
        }

        if (result.script_url) {
          setScriptUrl(result.script_url);
        }

        if (result.gcode) {
          setGcodeContent(result.gcode);
          setGcodeUrl(result.gcode_url || null);
        }

        // Update lines & nails count
        setLines(linesToUse);
        setNails(nailsVal);

        // Update static string art image directly without triggering weaving animation
        const rawStringArtUrl = result.stringart_url
          ? result.stringart_url
          : `${BACKEND_URL}/storage/images/${art.user_id || currentArt?.user_id}/stringart/${art.art_id}.png`;
        const freshStringArtUrl = safeCacheBustUrl(rawStringArtUrl);
        if (freshStringArtUrl) {
          setStringartUrl(freshStringArtUrl);
        }
        setRenderKey((k) => k + 1);

        setIsStringAnimating(false);
        setIsAnimPaused(false);
        setIsAnimComplete(true);
        setAnimProgress({ current: linesToUse, total: linesToUse, pct: 100 });

        // Center position & reset zoom for string art display
        pan.setValue({ x: 0, y: 0 });
        pan.setOffset({ x: 0, y: 0 });
        scale.setValue(1);
      }
    } catch (err: any) {
      console.error('Regeneration error:', err);
      Alert.alert(
        'Regeneration Failed',
        err.message || 'Could not regenerate string art. Please check connection and try again.'
      );
    }
  };

  const handleTogglePause = () => {
    if (stringAnimRef.current) {
      stringAnimRef.current.togglePause();
      setIsAnimPaused((prev) => !prev);
    }
  };

  const handleStopAnim = () => {
    if (stringAnimRef.current) {
      stringAnimRef.current.stop();
      setIsAnimPaused(false);
      setIsAnimComplete(true);
      setIsStringAnimating(false);
    }
  };

  const handleReplayAnim = () => {
    if (stringAnimRef.current) {
      setIsAnimPaused(false);
      setIsAnimComplete(false);
      setIsStringAnimating(true);
      setAnimProgress({ current: 0, total: lines, pct: 0 });
      stringAnimRef.current.replay();
    }
  };

  const handleAnimProgress = useCallback((current: number, total: number, pct: number) => {
    setAnimProgress({ current, total, pct });
  }, []);

  const handleAnimComplete = useCallback(() => {
    setIsAnimComplete(true);
    setIsAnimPaused(false);
    setIsStringAnimating(false);
  }, []);

  const handleZoomDelta = (delta: number) => {
    scale.stopAnimation();
    const newScale = Math.max(0.35, Math.min(4.5, Number((scaleValue.current + delta).toFixed(2))));
    scale.setValue(newScale);
    scaleValue.current = newScale;
    initialScale.current = newScale;
    setZoomPercentage(Math.round(newScale * 100));
  };

  const handleResetZoom = () => {
    scale.stopAnimation();
    pan.stopAnimation();
    pan.flattenOffset();
    pan.setValue({ x: 0, y: 0 });
    pan.setOffset({ x: 0, y: 0 });
    scale.setValue(1);
    scaleValue.current = 1;
    initialScale.current = 1;
    initialDistance.current = null;
    setZoomPercentage(100);
  };

  const handleReset = async () => {
    // 1. Instantly kill any active animations on scale and pan
    scale.stopAnimation();
    pan.stopAnimation();

    // 2. Synchronously reset scale to 1 (100%) and pan to (0, 0)
    pan.flattenOffset();
    pan.setValue({ x: 0, y: 0 });
    pan.setOffset({ x: 0, y: 0 });
    scale.setValue(1);
    scaleValue.current = 1;
    initialScale.current = 1;
    initialDistance.current = null;
    setZoomPercentage(100);

    // 3. Clear generated G-Code & string animation state
    setGcodeContent(null);
    setGcodeUrl(null);
    setStringartUrl(null);
    setIsStringAnimating(false);
    setIsAnimPaused(false);
    setIsAnimComplete(false);
    setIsUnlocked(false);
    setAnimProgress({ current: 0, total: lines, pct: 0 });

    // 4. Immediately restore original photo from local cache if available
    if (originalLocalUri) {
      setLocalImageUri(originalLocalUri);
    }

    try {
      // 5. Call backend /reset API to delete canvas image & G-Code, and restore original photo in DB
      const result = await resetArt(art.art_id);

      // 6. If no local uri, load original photo from server response
      if (result && result.image_url) {
        const freshUrl = safeCacheBustUrl(result.image_url);
        if (freshUrl) setUploadedImageUrl(freshUrl);
        if (!originalLocalUri) {
          setLocalImageUri(null);
        }
      }

      Alert.alert('↺ Reset Complete', 'Canvas & G-code deleted. Original photo loaded.');
    } catch (err: any) {
      console.error('Reset error:', err);
      // Fallback local reset even if network issue
      scale.stopAnimation();
      pan.stopAnimation();
      pan.flattenOffset();
      pan.setValue({ x: 0, y: 0 });
      pan.setOffset({ x: 0, y: 0 });
      scale.setValue(1);
      scaleValue.current = 1;
      initialScale.current = 1;
      initialDistance.current = null;
      setZoomPercentage(100);
      setGcodeContent(null);
      setGcodeUrl(null);
      setStringartUrl(null);
      setIsStringAnimating(false);
      setIsAnimPaused(false);
      setIsAnimComplete(false);
      setIsUnlocked(false);
      setAnimProgress({ current: 0, total: lines, pct: 0 });
    }
  };

  // Resolve active image URI (local preview or remote server storage URL)
  const displayImageUri =
    localImageUri ||
    (uploadedImageUrl
      ? uploadedImageUrl.startsWith('http://') || uploadedImageUrl.startsWith('https://')
        ? uploadedImageUrl
        : `${BACKEND_URL}${uploadedImageUrl}`
      : null);

  // Resolve string art image URI after unlock (direct from backend storage)
  const resolvedStringArtUri =
    stringartUrl
      ? stringartUrl.startsWith('http://') || stringartUrl.startsWith('https://')
        ? stringartUrl
        : `${BACKEND_URL}${stringartUrl.startsWith('/') ? '' : '/'}${stringartUrl}`
      : `${BACKEND_URL}/storage/images/${art.user_id || currentArt?.user_id}/stringart/${art.art_id}.png`;

  // Keep canInteractRef updated on every render
  canInteractRef.current = !gcodeContent && !!displayImageUri;

  // Natural uncropped dimensions fitting inside circular canvas
  const aspect = imageAspect && imageAspect > 0 ? imageAspect : 1;
  let imgWidth = canvasSize;
  let imgHeight = canvasSize;
  if (aspect >= 1) {
    // Landscape photo: fits full width of canvas hoop, height is proportional
    imgWidth = canvasSize;
    imgHeight = canvasSize / aspect;
  } else {
    // Portrait photo: fits full height of canvas hoop, width is proportional
    imgHeight = canvasSize;
    imgWidth = canvasSize * aspect;
  }

  // If user opened Manual Weaving Instructions PDF screen
  if (showScriptsView) {
    return (
      <ScriptsView
        art={{
          ...art,
          lines: lines,
          gcode: gcodeContent || art.gcode,
          gcode_url: gcodeUrl || art.gcode_url,
          script_url: scriptUrl || currentArt?.script_url || art.script_url,
        }}
        onBack={() => setShowScriptsView(false)}
      />
    );
  }

  // If user opened Voice Guidance Assistant screen
  if (showVoiceView) {
    return (
      <VoiceAssistantView
        art={art}
        onBack={() => setShowVoiceView(false)}
      />
    );
  }

  return (
    <View style={styles.safeContainer}>
      <StatusBar style="dark" />
      <View style={styles.screenWrapper}>
        <ScrollView
          style={styles.scrollContainer}
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingTop: topPadding,
              paddingBottom: bottomPadding,
            },
          ]}
          showsVerticalScrollIndicator={false}
          scrollEnabled={!isGenerating && !isInteracting}
          bounces={false}
        >
          {/* 1. TOP SECTION: Back Button, Breadcrumb, Parameters & Live Touch Controls */}
          <View style={styles.topSection}>
            {/* Top Bar: Back Button & Credits Showcase */}
            <View style={styles.topBar}>
              <TouchableOpacity
                style={[styles.backBtn, Shadows.card]}
                onPress={() => {
                  if (isGenerating) {
                    Alert.alert('Please wait', 'Your Art is Processing, Please wait');
                    return;
                  }
                  onBack();
                }}
                activeOpacity={0.8}
              >
                <ArrowLeft size={16} color={Colors.text} />
                <Text style={styles.backBtnText}>Back</Text>
              </TouchableOpacity>

              {/* Buy Credits Pill */}
              <TouchableOpacity
                style={styles.creditsPill}
                onPress={() => {
                  if (isGenerating) {
                    Alert.alert('Please wait', 'Your Art is Processing, Please wait');
                    return;
                  }

                  if (onNavigateBilling) {
                    onNavigateBilling();
                  } else {
                    Alert.alert(
                      '🪙 Wallet & Credits',
                      `You currently have ${wallet} credits.\n1 Credit = 1 String Art generation.`
                    );
                  }
                }}
                activeOpacity={0.8}
              >
                <Coins size={13} color="#8A660C" />
                <Text style={styles.creditsCount}>
                  {wallet !== null ? `${wallet} ${wallet === 1 ? 'Credit' : 'Credits'}` : '...'}
                </Text>
                <View style={styles.creditsAddBadge}>
                  <Text style={styles.creditsAddText}>+ Buy</Text>
                </View>
              </TouchableOpacity>
            </View>

            {/* Breadcrumb Navigation Row */}
            <View style={styles.breadcrumbRow}>
              <View style={styles.breadcrumbItem}>
                <Home size={14} color={Colors.textSecondary} />
                <Text style={styles.breadcrumbText}>Home</Text>
              </View>
              <Text style={styles.breadcrumbSlash}>/</Text>
              <View style={styles.breadcrumbItem}>
                <Sparkles size={14} color={Colors.textSecondary} />
                <Text style={styles.breadcrumbText}>String Generation</Text>
              </View>
              <Text style={styles.breadcrumbSlash}>/</Text>
              <View style={styles.breadcrumbItem}>
                <Palette size={14} color={Colors.primary} />
                <Text
                  style={[styles.breadcrumbText, styles.breadcrumbActiveText]}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  {art.art_name}
                </Text>
              </View>
            </View>

            {/* Parameters Section: Lines Slider, Nails Slider (before generation only) & Thread Selector (always showcased) */}
            <View style={styles.parametersRow}>
              {/* 1. Lines Slider (Hidden after generation) */}
              {!isGenerated && (
                <LinesSlider
                  label="Lines"
                  value={lines}
                  onChange={setLines}
                  min={3500}
                  max={5000}
                  step={100}
                />
              )}

              {/* 2. Nails Slider (Hidden after generation) */}
              {!isGenerated && (
                <LinesSlider
                  label="Nails"
                  value={nails}
                  onChange={setNails}
                  min={200}
                  max={500}
                  step={10}
                />
              )}

              {/* 3. Thread Thickness Selector (Showcased both before & after generation) */}
              <View style={styles.threadRow}>
                <Text style={styles.threadLabel}>Thread</Text>
                <View style={styles.threadPillsContainer}>
                  {['0.11 mm', '0.16 mm', '0.19 mm'].map((tVal) => {
                    const isSelected = (thread || '0.16 mm') === tVal;
                    return (
                      <TouchableOpacity
                        key={tVal}
                        style={[
                          styles.threadPill,
                          isSelected && styles.threadPillActive,
                        ]}
                        onPress={() => setThread(tVal)}
                        activeOpacity={0.75}
                      >
                        <Text
                          style={[
                            styles.threadPillText,
                            isSelected && styles.threadPillTextActive,
                          ]}
                        >
                          {tVal}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </View>

            {/* Touch Gesture Guide Bar when Image is Loaded & Not Animating */}
            {displayImageUri && !gcodeContent && (
              <View style={styles.imageControlsRow}>
                {/* Drag & Pinch Hints */}
                <View style={styles.dragNoticeGroup}>
                  <Move size={12} color="#6B655D" />
                  <Text style={styles.dragNoticeText}>Drag to Pan • Pinch to Zoom</Text>
                </View>

                {/* Live Zoom Controls: [-] [100%] [+] */}
                <View style={styles.zoomControlsGroup}>
                  <TouchableOpacity
                    style={styles.zoomStepBtn}
                    onPress={() => handleZoomDelta(-0.2)}
                    activeOpacity={0.7}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Minus size={13} color="#1C1917" />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.zoomValueBadge}
                    onPress={handleResetZoom}
                    activeOpacity={0.7}
                    hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
                  >
                    <Text style={styles.zoomValueText}>{zoomPercentage}%</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.zoomStepBtn}
                    onPress={() => handleZoomDelta(0.2)}
                    activeOpacity={0.7}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Plus size={13} color="#1C1917" />
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>

          {/* 2. CENTER SECTION: Circular String Art Hoop / Frame (Centered Vertically) */}
          <View style={styles.centerSection}>
            <View style={styles.hoopWrapper}>
              <View
                style={[
                  styles.hoopCircle,
                  { width: hoopSize, height: hoopSize, borderRadius: hoopSize / 2 },
                ]}
              >
                {/* Outer Pin Perimeter Ring */}
                <View
                  style={[
                    styles.pinPerimeterRing,
                    {
                      width: hoopSize - 6,
                      height: hoopSize - 6,
                      borderRadius: (hoopSize - 6) / 2,
                    },
                  ]}
                >
                  {/* Canvas Interior Area: Renders String Art Animation from G-Code or Draggable Image */}
                  <View
                    key={gcodeContent ? 'canvas-anim' : `canvas-image-${uploadedImageUrl || 'default'}`}
                    style={[
                      styles.canvasInterior,
                      {
                        width: canvasSize,
                        height: canvasSize,
                        borderRadius: canvasSize / 2,
                      },
                    ]}
                    {...panResponder.panHandlers}
                  >
                    {isGenerated && isUnlocked ? (
                      /* Phase 3: After Unlock -> Direct String Art Image from storage (no string animation) */
                      <View
                        style={{
                          width: canvasSize,
                          height: canvasSize,
                          borderRadius: canvasSize / 2,
                          overflow: 'hidden',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Image
                          key={`stringart-${resolvedStringArtUri}-${renderKey}`}
                          source={{ uri: resolvedStringArtUri }}
                          style={{
                            width: canvasSize,
                            height: canvasSize,
                            borderRadius: canvasSize / 2,
                          }}
                          resizeMode="cover"
                          onLoadStart={() => setIsImageLoading(true)}
                          onLoadEnd={() => setIsImageLoading(false)}
                          onError={(e) => {
                            console.warn('[StringArt Image Load Error]', e.nativeEvent.error);
                            setIsImageLoading(false);
                          }}
                        />
                        {isImageLoading && (
                          <View
                            style={[
                              StyleSheet.absoluteFill,
                              {
                                alignItems: 'center',
                                justifyContent: 'center',
                                backgroundColor: 'rgba(255, 255, 255, 0.6)',
                                borderRadius: canvasSize / 2,
                              },
                            ]}
                          >
                            <ActivityIndicator size="small" color={Colors.primary} />
                          </View>
                        )}
                      </View>
                    ) : gcodeContent ? (
                      /* Phase 2: Preview Mode -> String Animation Canvas on variable pins circle */
                      <StringAnimationCanvas
                        ref={stringAnimRef}
                        gcode={gcodeContent}
                        canvasSize={canvasSize}
                        numPins={nails || art.nails || 240}
                        threadThickness={thread}
                        onProgress={handleAnimProgress}
                        onComplete={handleAnimComplete}
                        renderCompletedInstantly={!isStringAnimating && isAnimComplete}
                      />
                    ) : displayImageUri ? (
                      <Animated.View
                        style={[
                          styles.draggableContainer,
                          {
                            width: imgWidth,
                            height: imgHeight,
                            transform: [
                              { translateX: pan.x },
                              { translateY: pan.y },
                              { scale: scale },
                            ],
                          },
                        ]}
                      >
                        <Image
                          source={{ uri: displayImageUri }}
                          style={styles.draggableImage}
                          resizeMode="contain"
                        />
                      </Animated.View>
                    ) : (
                      <TouchableOpacity
                        style={styles.placeholderCenter}
                        onPress={handleOpenInstructionsModal}
                        activeOpacity={0.8}
                      >
                        <ImageIcon size={32} color="#B8AFA2" />
                        <Text style={styles.placeholderText}>
                          Tap Gallery to Upload Image
                        </Text>
                        <Text style={styles.placeholderSub}>
                          Then drag & zoom inside the {nails || art.nails || 240}-pin circle
                        </Text>
                      </TouchableOpacity>
                    )}

                    {/* Uploading Spinner Overlay */}
                    {isUploading && (
                      <View style={styles.uploadingOverlay}>
                        <ActivityIndicator size="large" color={Colors.primary} />
                        <Text style={styles.uploadingText}>Saving image to storage...</Text>
                      </View>
                    )}

                    {/* AI Background Removal Processing Overlay */}
                    {isGenerating && (
                      <View style={styles.generatingOverlay}>
                        <ActivityIndicator size="large" color="#FFFFFF" />
                        <Text style={styles.generatingTitle}>Processing...</Text>
                      </View>
                    )}
                  </View>
                </View>
              </View>
            </View>

          </View>

          {/* 3. BOTTOM SECTION: Anchored Action Buttons & Status (Positioned directly above [] O <) */}
          <View style={styles.bottomSection}>
            {/* 1. Real-time Weaving Progress Card (Only shown during active animation) */}
            {isStringAnimating && !isAnimComplete && (
              <View style={styles.progressCard}>
                <View style={styles.progressHeaderRow}>
                  <View style={styles.progressTitleGroup}>
                    <ActivityIndicator size="small" color={Colors.primary} />
                    <Text style={styles.progressTitleText}>Weaving String Art...</Text>
                  </View>
                  <Text style={styles.progressPctText}>{animProgress.pct}%</Text>
                </View>

                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      { width: `${animProgress.pct}%` },
                    ]}
                  />
                </View>

                <View style={styles.progressFooterRow}>
                  <Text style={styles.progressLinesCount}>
                    {animProgress.current.toLocaleString()} / {animProgress.total.toLocaleString()} Lines
                  </Text>
                  <Text style={styles.progressPinsText}>{nails || art.nails || 240} Pins</Text>
                </View>
              </View>
            )}

            {/* 2. String Art Complete Card (Only shown when UNLOCKED) */}
            {isGenerated && isUnlocked && (
              <View style={styles.completeCard}>
                <View style={styles.completeIconWrap}>
                  <CheckCircle2 size={18} color="#92610A" strokeWidth={2.4} />
                </View>
                <View style={styles.completeTextCol}>
                  <View style={styles.completeTitleRow}>
                    <Text style={styles.completeTitleText}>String Art Complete</Text>
                    <View style={styles.completeTag}>
                      <Text style={styles.completeTagText}>{nails || art.nails || 240} Pins</Text>
                    </View>
                    <View style={[styles.completeTag, { backgroundColor: '#F5ECCF' }]}>
                      <Text style={[styles.completeTagText, { color: '#6B4D06' }]}>{thread || '0.16 mm'}</Text>
                    </View>
                  </View>
                  <Text style={styles.completeSubText}>
                    {animProgress.total.toLocaleString()} lines woven with precision
                  </Text>
                </View>
              </View>
            )}

            <View style={styles.actionsRow}>
              {!isGenerated ? (
                /* State 1 (Before String Generation): [ Gallery ] [ Generate ] */
                <>
                  {/* Gallery Button */}
                  <TouchableOpacity
                    style={[styles.actionBtn, Shadows.card]}
                    onPress={handleOpenInstructionsModal}
                    activeOpacity={0.8}
                    disabled={isUploading}
                  >
                    {isUploading ? (
                      <ActivityIndicator size="small" color={Colors.primary} />
                    ) : (
                      <>
                        <ImageIcon size={18} color={Colors.text} />
                        <Text style={styles.actionBtnText}>Gallery</Text>
                      </>
                    )}
                  </TouchableOpacity>

                  {/* Generate Button */}
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.actionBtnPrimary, Shadows.card]}
                    onPress={handleGenerate}
                    activeOpacity={0.8}
                    disabled={isGenerating || isUploading}
                  >
                    {isGenerating ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Play size={18} color="#FFFFFF" fill="#FFFFFF" />
                    )}
                    <Text style={[styles.actionBtnText, { color: '#FFFFFF' }]}>
                      {isGenerating ? 'Processing...' : 'Generate'}
                    </Text>
                  </TouchableOpacity>
                </>
              ) : !isUnlocked ? (
                /* State 2 (Preview Mode - Generated, Not Unlocked): [ Try Another ] [ Unlock (1 Credit) ] */
                <>
                  {/* Try Another Button - Same position and styling as Gallery */}
                  <TouchableOpacity
                    style={[styles.actionBtn, Shadows.card]}
                    onPress={handleReset}
                    activeOpacity={0.8}
                    disabled={isGenerating || isUnlocking}
                  >
                    <RotateCcw size={18} color={Colors.text} />
                    <Text style={styles.actionBtnText}>Try Another</Text>
                  </TouchableOpacity>

                  {/* Unlock Button - Same position and orange styling as Generate */}
                  <TouchableOpacity
                    style={[styles.actionBtn, styles.actionBtnPrimary, Shadows.card]}
                    onPress={handleUnlock}
                    activeOpacity={0.8}
                    disabled={isGenerating || isUnlocking}
                  >
                    {isUnlocking ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Sparkles size={18} color="#FFFFFF" />
                    )}
                    <Text style={[styles.actionBtnText, { color: '#FFFFFF' }]}>
                      {isUnlocking ? 'Unlocking...' : 'Unlock (1 Credit)'}
                    </Text>
                  </TouchableOpacity>
                </>
              ) : (
                /* State 3 (After Unlock): 2x2 Grid [Reset, Regenerate] & [Instructions, Voice Assist] */
                <View style={styles.actionGridContainer}>
                  {/* Row 1: [ Reset ] [ Regenerate ] */}
                  <View style={styles.actionGridRow}>
                    {/* Reset Button */}
                    <TouchableOpacity
                      style={[styles.gridActionBtn, Shadows.card]}
                      onPress={handleReset}
                      activeOpacity={0.8}
                      disabled={isGenerating}
                    >
                      <RotateCcw size={16} color={Colors.text} />
                      <Text style={styles.gridActionBtnText}>Reset</Text>
                    </TouchableOpacity>

                    {/* Regenerate Button */}
                    <TouchableOpacity
                      style={[styles.gridActionBtn, styles.actionBtnPrimary, Shadows.card]}
                      onPress={() => {
                        setPopupLines(lines);
                        setPopupNails(nails);
                        setIsRegenerateModalOpen(true);
                      }}
                      activeOpacity={0.8}
                      disabled={isGenerating || isUploading}
                    >
                      {isGenerating ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Sparkles size={16} color="#FFFFFF" />
                      )}
                      <Text style={[styles.gridActionBtnText, { color: '#FFFFFF' }]}>
                        {isGenerating ? 'Processing...' : 'Regenerate'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* Row 2: [ Instructions ] [ Voice Assistance (dummy) ] */}
                  <View style={styles.actionGridRow}>
                    {/* Instructions Button */}
                    <TouchableOpacity
                      style={[styles.gridActionBtn, styles.instructionsBtn, Shadows.card]}
                      onPress={() => setShowScriptsView(true)}
                      activeOpacity={0.8}
                      disabled={isGenerating}
                    >
                      <FileText size={16} color="#1D4ED8" />
                      <Text style={[styles.gridActionBtnText, { color: '#1E40AF' }]}>
                        Instructions
                      </Text>
                    </TouchableOpacity>

                    {/* Voice Assistant Button (dummy right now) */}
                    <TouchableOpacity
                      style={[styles.gridActionBtn, styles.voiceBtn, Shadows.card]}
                      onPress={() => setShowVoiceView(true)}
                      activeOpacity={0.8}
                      disabled={isGenerating}
                    >
                      <Mic size={16} color="#B45309" />
                      <Text style={[styles.gridActionBtnText, { color: '#92400E' }]}>
                        Voice Assist
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </View>
          </View>
        </ScrollView>

        {/* Mobile Popup Modal: Select Lines for Regeneration */}
        <Modal
          visible={isRegenerateModalOpen}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setIsRegenerateModalOpen(false)}
        >
          <View style={styles.modalOverlay}>
            <TouchableOpacity
              style={styles.modalBackdrop}
              activeOpacity={1}
              onPress={() => setIsRegenerateModalOpen(false)}
            />
            <View style={[styles.modalSheet, Shadows.card]}>
              {/* Grab handle */}
              <View style={styles.modalGrabHandle} />

              {/* Header */}
              <View style={styles.modalHeader}>
                <View>
                  <Text style={styles.modalTitle}>Fine-Tune Parameters</Text>
                  <Text style={styles.modalSubtitle}>
                    Choose string art lines and nails density
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.modalCloseBtn}
                  onPress={() => setIsRegenerateModalOpen(false)}
                  activeOpacity={0.7}
                >
                  <X size={18} color="#78716C" />
                </TouchableOpacity>
              </View>

              {/* Lines Dragger inside popup */}
              <View style={styles.modalSliderContainer}>
                <LinesSlider
                  label="Lines"
                  value={popupLines}
                  onChange={setPopupLines}
                  min={3500}
                  max={5000}
                  step={100}
                />
              </View>

              {/* Quick Presets */}
              <View style={styles.presetsRow}>
                {[3500, 4000, 4500, 5000].map((preset) => (
                  <TouchableOpacity
                    key={preset}
                    style={[
                      styles.presetChip,
                      popupLines === preset && styles.presetChipActive,
                    ]}
                    onPress={() => setPopupLines(preset)}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.presetChipText,
                        popupLines === preset && styles.presetChipTextActive,
                      ]}
                    >
                      {preset}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Nails Dragger inside popup */}
              <View style={[styles.modalSliderContainer, { marginTop: 14 }]}>
                <LinesSlider
                  label="Nails"
                  value={popupNails}
                  onChange={setPopupNails}
                  min={200}
                  max={500}
                  step={10}
                />
              </View>

              {/* Quick Presets for Nails */}
              <View style={styles.presetsRow}>
                {[200, 240, 300, 360, 400, 500].map((preset) => (
                  <TouchableOpacity
                    key={preset}
                    style={[
                      styles.presetChip,
                      popupNails === preset && styles.presetChipActive,
                    ]}
                    onPress={() => setPopupNails(preset)}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.presetChipText,
                        popupNails === preset && styles.presetChipTextActive,
                      ]}
                    >
                      {preset}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Action Buttons in Modal */}
              <View style={styles.modalActionsRow}>
                <TouchableOpacity
                  style={[styles.modalBtn, styles.modalCancelBtn]}
                  onPress={() => setIsRegenerateModalOpen(false)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.modalCancelBtnText}>Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.modalBtn, styles.modalConfirmBtn, Shadows.card]}
                  onPress={() => {
                    setLines(popupLines);
                    setNails(popupNails);
                    setIsRegenerateModalOpen(false);
                    handleRegenerateWithLines(popupLines, popupNails);
                  }}
                  activeOpacity={0.8}
                >
                  <Sparkles size={16} color="#FFFFFF" />
                  <Text style={styles.modalConfirmBtnText}>Regenerate</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* Mobile Popup Modal: Photo Instructions & Upload (2 Slides) */}
        <Modal
          visible={isInstructionsModalOpen}
          transparent={true}
          animationType="fade"
          onRequestClose={() => setIsInstructionsModalOpen(false)}
        >
          <View style={styles.instructionsModalOverlay}>
            <TouchableOpacity
              style={styles.modalBackdrop}
              activeOpacity={1}
              onPress={() => setIsInstructionsModalOpen(false)}
            />
            <View
              style={[styles.instructionsCard, Shadows.card]}
              onLayout={(e) => {
                const w = e.nativeEvent.layout.width;
                if (w > 0) setModalCardWidth(w);
              }}
            >
              {/* Header Row */}
              <View style={styles.instructionsHeader}>
                <View style={styles.instructionsTitleGroup}>
                  <View style={styles.instructionsIconSquare}>
                    <ImagePlus size={18} color="#FFFFFF" strokeWidth={2.4} />
                  </View>
                  <Text style={styles.instructionsTitle}>Photo Instructions & Upload</Text>
                </View>
                <TouchableOpacity
                  style={styles.instructionsCloseBtn}
                  onPress={() => setIsInstructionsModalOpen(false)}
                  activeOpacity={0.7}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <X size={16} color="#44403C" />
                </TouchableOpacity>
              </View>

              {/* Horizontal 2-Slide ScrollView */}
              {(() => {
                const slideWidth = Math.max(280, modalCardWidth - 28);
                return (
                  <View style={{ width: slideWidth, overflow: 'hidden' }}>
                    <ScrollView
                      ref={instructionScrollRef}
                      horizontal
                      pagingEnabled
                      showsHorizontalScrollIndicator={false}
                      bounces={false}
                      onMomentumScrollEnd={(e) => {
                        const offsetX = e.nativeEvent.contentOffset.x;
                        const page = Math.round(offsetX / (slideWidth || 1));
                        if (page === 0 || page === 1) {
                          setActiveInstructionSlide(page);
                        }
                      }}
                      scrollEventThrottle={16}
                    >
                      {/* SLIDE 1: Required Photo Instructions & AI Tools */}
                      <View style={[styles.instructionSlidePage, { width: slideWidth }]}>
                        <ScrollView
                          showsVerticalScrollIndicator={false}
                          style={{ maxHeight: Math.min(windowHeight * 0.68, 540) }}
                          contentContainerStyle={{ paddingBottom: 6 }}
                        >
                          <View style={styles.instructionsBox}>
                            {/* Card Header with Info circle */}
                            <View style={styles.instructionsBoxHeader}>
                              <View style={styles.infoCircle}>
                                <Info size={13} color="#FFFFFF" strokeWidth={2.5} />
                              </View>
                              <Text style={styles.instructionsBoxTitle}>Required Photo Instructions:</Text>
                            </View>

                            {/* Two Columns: Bullets on Left, 2 Example Images on Right */}
                            <View style={styles.slide1ColumnsRow}>
                              {/* Left Column */}
                              <View style={styles.slide1LeftCol}>
                                <View style={styles.bulletList}>
                                  <View style={styles.bulletItem}>
                                    <View style={styles.goldBulletDot} />
                                    <Text style={styles.bulletText}>
                                      Use a <Text style={styles.bulletBold}>Black & White (Grayscale)</Text> photo.
                                    </Text>
                                  </View>

                                  <View style={styles.bulletItem}>
                                    <View style={styles.goldBulletDot} />
                                    <Text style={styles.bulletText}>
                                      Set <Text style={styles.bulletBold}>High Contrast</Text> so facial details are sharp and clear.
                                    </Text>
                                  </View>

                                  <View style={styles.bulletItem}>
                                    <View style={styles.goldBulletDot} />
                                    <Text style={styles.bulletText}>
                                      Allowed formats only <Text style={styles.bulletBold}>JPG, JPEG, or PNG</Text> (Max 5 MP).
                                    </Text>
                                  </View>

                                  <View style={styles.bulletItem}>
                                    <View style={styles.goldBulletDot} />
                                    <Text style={styles.bulletText}>
                                      If the image contains more than 1 person, keep their heads at the <Text style={styles.bulletBold}>same height</Text>.
                                    </Text>
                                  </View>

                                  <View style={styles.bulletItem}>
                                    <View style={styles.goldBulletDot} />
                                    <Text style={styles.bulletText}>
                                      Keep their heads close <Text style={styles.bulletBold}>together</Text>, preferably side by side.
                                    </Text>
                                  </View>

                                  <View style={styles.bulletItem}>
                                    <View style={styles.goldBulletDot} />
                                    <Text style={styles.bulletText}>
                                      Ensure all faces are clearly visible and not overlapping.
                                    </Text>
                                  </View>

                                  <View style={styles.bulletItem}>
                                    <View style={styles.goldBulletDot} />
                                    <Text style={styles.bulletText}>
                                      Maintain original facial features and expressions. Do not distort faces or body proportions.
                                    </Text>
                                  </View>
                                </View>
                              </View>

                              {/* Right Column: Two Example Cards */}
                              <View style={styles.slide1RightCol}>
                                <View style={styles.examplePhotoCard}>
                                  <Image
                                    source={INSTRUCTION_SINGLE_IMG}
                                    style={styles.examplePhotoImage}
                                    resizeMode="contain"
                                  />
                                  <View style={styles.examplePhotoBadge}>
                                    <Text style={styles.examplePhotoBadgeText} numberOfLines={1}>
                                      Single Person – Example
                                    </Text>
                                  </View>
                                </View>

                                <View style={[styles.examplePhotoCard, { marginTop: 6 }]}>
                                  <Image
                                    source={INSTRUCTION_MULTI_IMG}
                                    style={styles.examplePhotoImage}
                                    resizeMode="contain"
                                  />
                                  <View style={styles.examplePhotoBadge}>
                                    <Text style={styles.examplePhotoBadgeText} numberOfLines={1}>
                                      Multiple People – Example
                                    </Text>
                                  </View>
                                </View>
                              </View>
                            </View>

                            {/* Tip Box: Horizontally Aligned at Bottom across full width */}
                            <View style={styles.tipBox}>
                              <View style={styles.tipBoxHeaderRow}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                  <Sparkles size={12} color="#D97706" />
                                  <Text style={styles.tipBoxTitle}>Tip: You can use AI tools like</Text>
                                </View>
                                <View style={styles.aiToolsRow}>
                                  <View style={styles.aiToolPill}>
                                    <Image source={GOOGLE_LOGO_IMG} style={styles.aiToolLogo} resizeMode="contain" />
                                    <Text style={styles.aiToolText}>Gemini</Text>
                                  </View>
                                  <Text style={styles.aiOrText}>or</Text>
                                  <View style={styles.aiToolPill}>
                                    <Image source={CHATGPT_LOGO_IMG} style={styles.aiToolLogo} resizeMode="contain" />
                                    <Text style={styles.aiToolText}>ChatGPT</Text>
                                  </View>
                                </View>
                              </View>
                              <Text style={styles.tipBoxSubtext}>
                                to create a clean, high-contrast, black & white portrait that meets these guidelines.
                              </Text>
                            </View>
                          </View>
                        </ScrollView>
                      </View>

                      {/* SLIDE 2: String Art Generation – Photo Comparison */}
                      <View style={[styles.instructionSlidePage, { width: slideWidth }]}>
                        <ScrollView
                          showsVerticalScrollIndicator={false}
                          style={{ maxHeight: Math.min(windowHeight * 0.68, 540) }}
                          contentContainerStyle={{ paddingBottom: 6 }}
                        >
                          <View style={styles.instructionsBox}>
                            {/* Card Header with Image icon and Subtitle */}
                            <View style={styles.slide2HeaderRow}>
                              <View style={styles.imageCircle}>
                                <ImageIcon size={13} color="#FFFFFF" strokeWidth={2.4} />
                              </View>
                              <View style={{ flex: 1 }}>
                                <Text style={styles.instructionsBoxTitle}>
                                  String Art Generation – Photo Comparison
                                </Text>
                                <Text style={styles.slide2Subtitle}>
                                  The quality of the string art depends on the photo you upload.
                                </Text>
                              </View>
                            </View>

                            {/* Comparison Graphic (slide2.png) */}
                            <View style={styles.slide2ImageWrapper}>
                              <Image
                                source={SLIDE2_IMG}
                                style={styles.slide2ComparisonImage}
                                resizeMode="contain"
                              />
                            </View>

                            {/* Key Takeaway Box */}
                            <View style={styles.takeawayBox}>
                              <Sparkles size={16} color="#D97706" style={{ marginTop: 2, marginRight: 6 }} />
                              <Text style={styles.takeawayText}>
                                <Text style={styles.takeawayTitle}>Key Takeaway: </Text>
                                Use a high-contrast{' '}
                                <Text style={styles.takeawayBold}>Black & White (Grayscale)</Text> photo for
                                the best and clearest string art result.
                              </Text>
                            </View>
                          </View>
                        </ScrollView>
                      </View>
                    </ScrollView>

                    {/* Bottom Navigation Row: Cancel/Previous, Dots, Choose Photo */}
                    <View style={styles.instructionsActionsRow}>
                      {/* Left Button: Cancel on slide 0, Previous on slide 1 */}
                      {activeInstructionSlide === 0 ? (
                        <TouchableOpacity
                          style={styles.instructionsCancelBtn}
                          onPress={() => setIsInstructionsModalOpen(false)}
                          activeOpacity={0.7}
                        >
                          <Text style={styles.instructionsCancelBtnText}>Cancel</Text>
                        </TouchableOpacity>
                      ) : (
                        <TouchableOpacity
                          style={styles.instructionsPreviousBtn}
                          onPress={() => goToInstructionSlide(0)}
                          activeOpacity={0.75}
                        >
                          <ChevronLeft size={16} color="#44403C" strokeWidth={2.4} />
                          <Text style={styles.instructionsPreviousBtnText}>Previous</Text>
                        </TouchableOpacity>
                      )}

                      {/* Center: 2 Pagination Dots */}
                      <View style={styles.instructionDotsContainer}>
                        <TouchableOpacity
                          onPress={() => goToInstructionSlide(0)}
                          style={[
                            styles.instructionDot,
                            activeInstructionSlide === 0 && styles.instructionDotActive,
                          ]}
                          activeOpacity={0.8}
                        />
                        <TouchableOpacity
                          onPress={() => goToInstructionSlide(1)}
                          style={[
                            styles.instructionDot,
                            activeInstructionSlide === 1 && styles.instructionDotActive,
                          ]}
                          activeOpacity={0.8}
                        />
                      </View>

                      {/* Right Button: Choose Photo */}
                      <TouchableOpacity
                        style={[styles.choosePhotoBtn, Shadows.card]}
                        onPress={handleChoosePhoto}
                        activeOpacity={0.85}
                      >
                        <ImagePlus size={16} color="#FFFFFF" strokeWidth={2.2} />
                        <Text style={styles.choosePhotoBtnText}>Choose Photo</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })()}
            </View>
          </View>
        </Modal>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safeContainer: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  screenWrapper: {
    flex: 1,
    position: 'relative',
  },
  scrollContainer: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
    flexGrow: 1,
    justifyContent: 'space-between',
  },
  topSection: {
    width: '100%',
    gap: 8,
  },
  centerSection: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
    paddingVertical: 4,
  },
  bottomSection: {
    width: '100%',
    paddingTop: 8,
  },

  /* Top Bar */
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  creditsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingVertical: 5,
    paddingLeft: 10,
    paddingRight: 5,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: '#E5CA80',
    gap: 5,
  },
  creditsCount: {
    fontSize: 12,
    fontWeight: '700',
    color: '#7A5806',
  },
  creditsAddBadge: {
    backgroundColor: Colors.primary,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 9999,
  },
  creditsAddText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: '#E8E2D8',
  },
  backBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.text,
  },

  /* Breadcrumb */
  breadcrumbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    paddingVertical: 2,
  },
  breadcrumbItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  breadcrumbSlash: {
    fontSize: 13,
    color: Colors.textTertiary,
  },
  breadcrumbText: {
    fontSize: 13,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  breadcrumbActiveText: {
    color: Colors.text,
    fontWeight: '700',
    maxWidth: 140,
  },

  /* Parameters Row */
  parametersRow: {
    width: '100%',
    gap: 8,
    marginBottom: 6,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#E8E2D8',
  },
  threadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    paddingVertical: 2,
    gap: 8,
  },
  threadLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1C1917',
    width: 48,
    letterSpacing: 0.3,
  },
  threadPillsContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  threadPill: {
    flex: 1,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#FAF5EC',
    borderWidth: 1,
    borderColor: '#E8E2D8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  threadPillActive: {
    backgroundColor: '#1C1917',
    borderColor: '#1C1917',
  },
  threadPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#57534E',
  },
  threadPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },


  /* Action Buttons Row */
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    width: '100%',
  },
  actionGridContainer: {
    width: '100%',
    gap: 10,
  },
  actionGridRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: '100%',
  },
  gridActionBtn: {
    flex: 1,
    height: 46,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E8E2D8',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  gridActionBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.text,
  },
  instructionsBtn: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
  },
  voiceBtn: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
  },
  actionBtn: {
    flex: 1,
    height: 48,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E8E2D8',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  actionBtnPrimary: {
    backgroundColor: Colors.primary,
    borderColor: '#C99422',
  },
  actionBtnDanger: {
    backgroundColor: '#B13A4A',
    borderColor: '#9A2E3D',
  },
  actionBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.text,
  },

  /* Real-time Weaving Progress Card */
  progressCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E8E2D8',
    paddingVertical: 12,
    paddingHorizontal: 16,
    gap: 8,
    marginBottom: 10,
    ...Platform.select({
      ios: {
        shadowColor: '#1C1917',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 6,
      },
      android: {
        elevation: 2,
      },
      web: {
        boxShadow: '0 2px 8px rgba(28,25,23,0.05)',
      },
    }),
  },
  progressHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  progressTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  progressTitleText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#1C1917',
  },
  progressPctText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#735005',
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    width: '100%',
    height: 7,
    backgroundColor: '#F0ECE4',
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#E0AA32',
    borderRadius: 4,
  },
  progressFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  progressLinesCount: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#78716C',
    fontVariant: ['tabular-nums'],
  },
  progressPinsText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#A8A29E',
  },

  /* Completed String Art Notice Card */
  completeCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#E8D8AC',
    paddingVertical: 11,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 10,
    ...Platform.select({
      ios: {
        shadowColor: '#1C1917',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 6,
      },
      android: {
        elevation: 2,
      },
      web: {
        boxShadow: '0 2px 8px rgba(28,25,23,0.05)',
      },
    }),
  },
  completeIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FAF2DD',
    alignItems: 'center',
    justifyContent: 'center',
  },
  completeTextCol: {
    flex: 1,
    gap: 2,
  },
  completeTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  completeTitleText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1C1917',
  },
  completeTag: {
    backgroundColor: '#FAF2DD',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#EBDCB4',
  },
  completeTagText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#735005',
  },
  completeSubText: {
    fontSize: 11.5,
    fontWeight: '500',
    color: '#78716C',
  },

  /* Drag & Zoom Controls Row */
  imageControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FAF7F2',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E8E2D8',
  },
  dragNoticeGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dragNoticeText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#6B655D',
  },
  zoomControlsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  zoomStepBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E8E2D8',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#1C1917',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  zoomValueBadge: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E8E2D8',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 46,
  },
  zoomValueText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#735005',
  },

  /* Circular Hoop */
  hoopWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  hoopCircle: {
    backgroundColor: '#FAF7F2',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#B8AFA2',
    borderStyle: 'dashed',
    shadowColor: '#1C1917',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 18,
    elevation: 4,
  },
  pinPerimeterRing: {
    borderWidth: 1.5,
    borderColor: '#A89E90',
    borderStyle: 'dotted',
    alignItems: 'center',
    justifyContent: 'center',
  },
  canvasInterior: {
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },

  /* Draggable & Scalable Image inside Circle */
  draggableContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  draggableImage: {
    width: '100%',
    height: '100%',
  },

  placeholderCenter: {
    alignItems: 'center',
    gap: 8,
    padding: 20,
  },
  placeholderText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.text,
    textAlign: 'center',
  },
  placeholderSub: {
    fontSize: 11,
    color: Colors.textTertiary,
    textAlign: 'center',
  },

  /* Uploading overlay */
  uploadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    zIndex: 10,
  },
  uploadingText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.text,
  },
  generatingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(30, 27, 24, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 24,
    zIndex: 20,
  },
  generatingTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  generatingSub: {
    fontSize: 11,
    color: '#E8E2D8',
    textAlign: 'center',
    lineHeight: 16,
  },

  /* Mobile Popup Modal Styles */
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  modalBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
  },
  modalGrabHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D6D3D1',
    alignSelf: 'center',
    marginBottom: 14,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1C1917',
    marginBottom: 2,
  },
  modalSubtitle: {
    fontSize: 12,
    color: '#78716C',
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F5F5F4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSliderContainer: {
    paddingVertical: 12,
  },
  presetsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 20,
    marginTop: 4,
  },
  presetChip: {
    flex: 1,
    paddingVertical: 7,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    backgroundColor: '#F5F5F4',
    borderWidth: 1,
    borderColor: '#E7E5E4',
  },
  presetChipActive: {
    backgroundColor: '#1C1917',
    borderColor: '#1C1917',
  },
  presetChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#78716C',
  },
  presetChipTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  modalActionsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  modalBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  modalCancelBtn: {
    backgroundColor: '#F5F5F4',
    borderWidth: 1,
    borderColor: '#E7E5E4',
  },
  modalCancelBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#44403C',
  },
  modalConfirmBtn: {
    backgroundColor: '#1C1917',
  },
  modalConfirmBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  /* Photo Instructions Modal Styles (Matching App UI Theme & global.css) */
  instructionsModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 24,
  },
  instructionsCard: {
    width: '100%',
    maxWidth: 640,
    maxHeight: '92%',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#E7E5E4',
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 14,
    overflow: 'hidden',
  },
  instructionsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 10,
    marginBottom: 8,
  },
  instructionsTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  instructionsIconSquare: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#EAB308',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#EAB308',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 2,
  },
  instructionsTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#1C1917',
    letterSpacing: -0.3,
  },
  instructionsCloseBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  instructionSlidePage: {
    paddingHorizontal: 1,
  },
  instructionsBox: {
    backgroundColor: '#FFFDF7',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#FDE68A',
    padding: 10,
  },
  instructionsBoxHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  infoCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#D97706',
    justifyContent: 'center',
    alignItems: 'center',
  },
  instructionsBoxTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#854D0E',
    letterSpacing: -0.2,
  },
  slide1ColumnsRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  slide1LeftCol: {
    flex: 1.25,
    paddingRight: 6,
  },
  bulletList: {
    gap: 4.5,
  },
  bulletItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 5,
  },
  goldBulletDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#D97706',
    marginTop: 4,
  },
  bulletText: {
    flex: 1,
    fontSize: 10,
    color: '#292524',
    lineHeight: 14,
  },
  bulletBold: {
    fontWeight: '700',
    color: '#0C0A09',
  },
  slide1RightCol: {
    flex: 1,
    paddingLeft: 4,
  },
  examplePhotoCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    overflow: 'hidden',
  },
  examplePhotoImage: {
    width: '100%',
    height: 88,
    backgroundColor: '#FFFFFF',
  },
  examplePhotoBadge: {
    backgroundColor: '#E5E7EB',
    paddingVertical: 3.5,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  examplePhotoBadgeText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#374151',
  },
  tipBox: {
    backgroundColor: '#FEF9C3',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FDE68A',
    paddingVertical: 6,
    paddingHorizontal: 8,
    marginTop: 8,
  },
  tipBoxHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 2.5,
  },
  tipBoxTitle: {
    fontSize: 10,
    fontWeight: '800',
    color: '#854D0E',
  },
  aiToolsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  aiToolPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    gap: 3.5,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  aiToolLogo: {
    width: 13,
    height: 13,
    borderRadius: 2,
  },
  aiToolText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#111827',
  },
  aiOrText: {
    fontSize: 9.5,
    fontWeight: '600',
    color: '#6B7280',
  },
  tipBoxSubtext: {
    fontSize: 9,
    color: '#713F12',
    lineHeight: 12,
  },
  slide2HeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 6,
  },
  imageCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#D97706',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 1,
  },
  slide2Subtitle: {
    fontSize: 11,
    fontWeight: '500',
    color: '#78716C',
    marginTop: 1,
    lineHeight: 15,
  },
  slide2ImageWrapper: {
    width: '100%',
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#FBF8F1',
    marginVertical: 4,
  },
  slide2ComparisonImage: {
    width: '100%',
    height: undefined,
    aspectRatio: 821 / 677,
  },
  takeawayBox: {
    backgroundColor: '#FEF9C3',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FDE68A',
    paddingVertical: 7,
    paddingHorizontal: 9,
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  takeawayText: {
    flex: 1,
    fontSize: 10.5,
    color: '#292524',
    lineHeight: 15,
  },
  takeawayTitle: {
    fontWeight: '800',
    color: '#854D0E',
  },
  takeawayBold: {
    fontWeight: '700',
    color: '#0C0A09',
  },
  instructionsActionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 12,
    paddingHorizontal: 4,
  },
  instructionsCancelBtn: {
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  instructionsCancelBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#44403C',
  },
  instructionsPreviousBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F5F5F4',
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  instructionsPreviousBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#374151',
  },
  instructionDotsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  instructionDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#D1D5DB',
  },
  instructionDotActive: {
    backgroundColor: '#D97706',
  },
  choosePhotoBtn: {
    backgroundColor: '#D97706',
    height: 42,
    paddingHorizontal: 18,
    borderRadius: 21,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    shadowColor: '#D97706',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 3,
  },
  choosePhotoBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
