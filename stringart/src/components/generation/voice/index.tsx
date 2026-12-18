import React, { useRef, useMemo, useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  ActivityIndicator,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { WebView } from 'react-native-webview';
import {
  ArrowLeft,
  ArrowRight,
  Play,
  Pause,
  Square,
  RotateCcw,
  SkipBack,
  SkipForward,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ChevronDown,
  Check,
  Volume2,
  Clock,
  Sparkles,
  AlertCircle,
  Minus,
  Plus,
} from 'lucide-react-native';
import { Colors, Shadows } from '@/constants/theme';
import { CreatedArt } from '@/hooks/useStringGeneration';
import { useVoiceAsistance } from '@/hooks/useVoiceAsistance';

interface VoiceAssistantViewProps {
  art: CreatedArt;
  onBack: () => void;
  onSessionExpired?: () => void;
}

const INTERVAL_PRESETS = [1, 2, 3, 5, 8];
const THREAD_OPTIONS = ['0.11 mm', '0.16 mm', '0.19 mm'];
const WebViewComponent = WebView as any;

/**
 * String Art Animation Canvas for Hands-Free Voice Weaving
 * Features 240 perimeter pins and interactive step-by-step string weaving (forward & reverse).
 */
interface VoiceStringAnimationCanvasProps {
  steps: Array<{ from: number; to: number }>;
  currentStepIndex: number;
  totalSteps: number;
  canvasSize: number;
  numPins?: number;
  intervalSec: number;
  isPlaying: boolean;
  isPaused: boolean;
  isStopped: boolean;
  isFastSeeking?: boolean;
  threadThickness?: string | number;
  replayKey: number;
}

function VoiceStringAnimationCanvas({
  steps,
  currentStepIndex,
  totalSteps,
  canvasSize,
  numPins = 240,
  intervalSec,
  isPlaying,
  isPaused,
  isStopped,
  isFastSeeking = false,
  threadThickness = '0.16 mm',
  replayKey,
}: VoiceStringAnimationCanvasProps) {
  const webViewRef = useRef<any>(null);
  const [isReady, setIsReady] = useState(false);
  const prevStepIndexRef = useRef(currentStepIndex);
  const currentStepRef = useRef(currentStepIndex);
  currentStepRef.current = currentStepIndex;

  // Parse numerical thread thickness
  const thickness = useMemo(() => {
    if (typeof threadThickness === 'number') return threadThickness;
    const parsed = parseFloat(String(threadThickness).replace(/[^\d.]/g, ''));
    return !isNaN(parsed) && parsed > 0 ? parsed : 0.16;
  }, [threadThickness]);

  const thicknessRef = useRef(thickness);
  thicknessRef.current = thickness;

  // Convert steps to compact array of [from, to] pairs
  const stepsData = useMemo(() => {
    return steps.map((s) => [s.from, s.to]);
  }, [steps]);

  // Generate HTML with high-DPI HTML5 canvas & 240 perimeter pins
  // Note: thickness is intentionally excluded from dependencies so WebView does not reload on thread changes!
  const htmlContent = useMemo(() => {
    const size = Math.round(canvasSize);
    const stepsJson = JSON.stringify(stepsData);
    const initialStep = currentStepRef.current;
    const initialThickness = thicknessRef.current;

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body {
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: transparent;
      display: flex;
      align-items: center;
      justify-content: center;
      user-select: none;
      -webkit-user-select: none;
    }
    #artCanvas {
      display: block;
      background: transparent;
    }
  </style>
</head>
<body>
  <canvas id="artCanvas"></canvas>
  <script>
    (function() {
      const canvas = document.getElementById('artCanvas');
      const size = ${size};
      const numPins = ${numPins};
      const steps = ${stepsJson};
      const totalSteps = steps.length;
      const FIXED_OPACITY = 0.98;
      let currentThickness = ${initialThickness};

      const dpr = Math.min(window.devicePixelRatio || 2, 3);
      canvas.width = Math.round(size * dpr);
      canvas.height = Math.round(size * dpr);
      canvas.style.width = size + 'px';
      canvas.style.height = size + 'px';

      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.scale(dpr, dpr);

      // 1. Calculate 240 Pins evenly around perimeter of circular hoop
      const pins = [];
      const r = size / 2 - 14;
      const cx = size / 2;
      const cy = size / 2;

      for (let i = 0; i < numPins; i++) {
        const a = (i * 2 * Math.PI) / numPins;
        pins.push({
          x: cx + r * Math.cos(a),
          y: cy + r * Math.sin(a),
          pinNum: i + 1,
        });
      }

      function pinIdx(pNum) {
        return ((pNum - 1) % numPins + numPins) % numPins;
      }

      let currentStep = ${initialStep};
      let drawnLinesCount = ${initialStep >= 0 ? initialStep + 1 : 0};
      let animTimer = null;
      let animStartTime = 0;
      let isAnimating = false;
      let animData = null;

      // 2. Base Drawing: Circular Hoop Board and 240 Pins
      function drawBase() {
        ctx.clearRect(0, 0, size, size);

        // Circular canvas face
        ctx.beginPath();
        ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();

        // Inner guide ring
        ctx.beginPath();
        ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Outer wooden/metallic hoop border
        ctx.beginPath();
        ctx.arc(cx, cy, r + 6.5, 0, Math.PI * 2);
        ctx.strokeStyle = '#292524';
        ctx.lineWidth = 3.5;
        ctx.stroke();

        // Perimeter Pins
        const milestoneStep = Math.max(10, Math.round(numPins / 8 / 5) * 5);
        for (let i = 0; i < numPins; i++) {
          const p = pins[i];
          const isMilestone = (p.pinNum % milestoneStep === 0) || p.pinNum === 1 || p.pinNum === numPins;

          ctx.beginPath();
          if (isMilestone) {
            ctx.arc(p.x, p.y, 2.0, 0, Math.PI * 2);
            ctx.fillStyle = '#475569';
            ctx.fill();

            // Milestone pin label (1, 30, 60, 90, 120, 150, 180, 210, 240)
            const angle = (i * 2 * Math.PI) / numPins;
            const textR = r - 9;
            const tx = cx + textR * Math.cos(angle);
            const ty = cy + textR * Math.sin(angle);

            ctx.font = '600 7px -apple-system, BlinkMacSystemFont, sans-serif';
            ctx.fillStyle = '#94A3B8';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(p.pinNum), tx, ty);
          } else {
            ctx.arc(p.x, p.y, 1.15, 0, Math.PI * 2);
            ctx.fillStyle = '#CBD5E1';
            ctx.fill();
          }
        }
      }

      // 3. Draw Completed Strings (lines 0 to count - 1) matching StringAnimationCanvas.tsx
      function drawWovenStrings(count) {
        if (count <= 0) return;
        const maxCount = Math.min(count, totalSteps);

        ctx.strokeStyle = 'rgba(0,0,0,' + FIXED_OPACITY + ')';
        ctx.lineWidth = currentThickness * (size / 500);

        ctx.beginPath();
        for (let i = 0; i < maxCount; i++) {
          const step = steps[i];
          if (!step) continue;
          const p1 = pins[pinIdx(step[0])];
          const p2 = pins[pinIdx(step[1])];
          if (p1 && p2) {
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
          }
        }
        ctx.stroke();
      }

      // 4. Highlight Active Pins (FROM in Amber, TO in Electric Blue)
      function drawActivePins(stepIdx) {
        if (stepIdx < 0 || stepIdx >= totalSteps) return;
        const step = steps[stepIdx];
        if (!step) return;

        const fromP = pins[pinIdx(step[0])];
        const toP = pins[pinIdx(step[1])];

        if (fromP) {
          // FROM Pin Glow
          ctx.beginPath();
          ctx.arc(fromP.x, fromP.y, 5.5, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(245, 158, 11, 0.25)';
          ctx.fill();
          ctx.strokeStyle = '#F59E0B';
          ctx.lineWidth = 1.8;
          ctx.stroke();

          // Center dot
          ctx.beginPath();
          ctx.arc(fromP.x, fromP.y, 2.5, 0, Math.PI * 2);
          ctx.fillStyle = '#D97706';
          ctx.fill();
        }

        if (toP) {
          // TO Pin Glow
          ctx.beginPath();
          ctx.arc(toP.x, toP.y, 6.5, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(37, 99, 235, 0.25)';
          ctx.fill();
          ctx.strokeStyle = '#2563EB';
          ctx.lineWidth = 2.0;
          ctx.stroke();

          // Center dot
          ctx.beginPath();
          ctx.arc(toP.x, toP.y, 3.0, 0, Math.PI * 2);
          ctx.fillStyle = '#1D4ED8';
          ctx.fill();
        }
      }

      // 5. Full Render
      function redrawFull(activeIdx, linesCount) {
        drawBase();
        drawWovenStrings(linesCount);
        drawActivePins(activeIdx);
      }

      // 6. Animation loop for forward weaving
      function stepAnim(timestamp) {
        if (!isAnimating || !animData) return;
        if (!animStartTime) animStartTime = timestamp;

        const elapsed = timestamp - animStartTime;
        const progress = Math.min(1.0, elapsed / animData.duration);
        // Ease-out quad
        const ease = 1 - (1 - progress) * (1 - progress);

        const fromP = animData.fromP;
        const toP = animData.toP;
        const currX = fromP.x + (toP.x - fromP.x) * ease;
        const currY = fromP.y + (toP.y - fromP.y) * ease;

        drawBase();
        drawWovenStrings(animData.targetStep);

        // Active weaving string (Glowing Amber)
        ctx.beginPath();
        ctx.moveTo(fromP.x, fromP.y);
        ctx.lineTo(currX, currY);
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = Math.max(0.6, currentThickness * (size / 500) * 2.5);
        ctx.stroke();

        // Moving thread tip / needle head
        ctx.beginPath();
        ctx.arc(currX, currY, 2.6, 0, Math.PI * 2);
        ctx.fillStyle = '#D97706';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(currX, currY, 5.0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(245, 158, 11, 0.3)';
        ctx.fill();

        drawActivePins(animData.targetStep);

        if (progress < 1.0) {
          animTimer = requestAnimationFrame(stepAnim);
        } else {
          isAnimating = false;
          animData = null;
          animStartTime = 0;
          drawnLinesCount = currentStep + 1;
          redrawFull(currentStep, drawnLinesCount);
        }
      }

      function startAnimation(targetStep, duration) {
        if (animTimer) cancelAnimationFrame(animTimer);
        const step = steps[targetStep];
        if (!step) {
          redrawFull(targetStep, targetStep + 1);
          return;
        }

        const fromP = pins[pinIdx(step[0])];
        const toP = pins[pinIdx(step[1])];

        isAnimating = true;
        animStartTime = 0;
        animData = {
          fromP: fromP,
          toP: toP,
          duration: duration || 280,
          targetStep: targetStep,
        };
        animTimer = requestAnimationFrame(stepAnim);
      }

      // Dynamic thread thickness update
      window.setThreadThickness = function(newThick, stepIndex) {
        currentThickness = Number(newThick) || 0.16;
        if (typeof stepIndex === 'number' && stepIndex >= 0) {
          currentStep = Math.min(stepIndex, totalSteps - 1);
          drawnLinesCount = currentStep + 1;
        } else {
          drawnLinesCount = Math.max(drawnLinesCount, currentStep + 1);
        }
        if (isAnimating && animData) {
          drawBase();
          drawWovenStrings(animData.targetStep);
          drawActivePins(animData.targetStep);
        } else {
          redrawFull(currentStep, drawnLinesCount);
        }
      };

      // 7. External API from React Native
      window.goToStep = function(targetStep, isForward, duration) {
        if (animTimer) cancelAnimationFrame(animTimer);
        isAnimating = false;
        animData = null;

        if (targetStep < 0) {
          currentStep = 0;
          drawnLinesCount = 0;
          redrawFull(0, 0);
          return;
        }

        const clampedStep = Math.min(targetStep, totalSteps - 1);
        const stepDelta = Math.abs(clampedStep - currentStep);

        if (isForward) {
          currentStep = clampedStep;
          drawnLinesCount = clampedStep + 1;
          // When jumping (+10 steps) or fast seeking, render all strings immediately!
          if (stepDelta > 1 || !duration || duration < 120) {
            redrawFull(clampedStep, drawnLinesCount);
          } else {
            startAnimation(clampedStep, duration || 280);
          }
        } else {
          // Backward / Reverse: REMOVE the string lines immediately!
          currentStep = clampedStep;
          drawnLinesCount = clampedStep + 1;
          redrawFull(clampedStep, drawnLinesCount);
        }
      };

      window.handleStop = function() {
        if (animTimer) cancelAnimationFrame(animTimer);
        isAnimating = false;
        animData = null;
        drawnLinesCount = Math.max(drawnLinesCount, currentStep + 1);
        redrawFull(currentStep, drawnLinesCount);
      };

      window.handleReplay = function() {
        if (animTimer) cancelAnimationFrame(animTimer);
        isAnimating = false;
        animData = null;
        currentStep = 0;
        drawnLinesCount = 0;
        redrawFull(0, 0);
        startAnimation(0, 320);
      };

      // Initial drawing
      redrawFull(currentStep, drawnLinesCount);

      // Tell React Native WebView is ready
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'READY' }));
      }
    })();
  </script>
</body>
</html>`;
  }, [canvasSize, stepsData, numPins]);

  const handleMessage = useCallback((event: any) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'READY') {
        setIsReady(true);
        // Instantly synchronize current step and thread thickness upon WebView readiness
        const syncScript = `
          if (window.setThreadThickness) {
            window.setThreadThickness(${thicknessRef.current}, ${currentStepRef.current});
          }
          if (window.goToStep) {
            window.goToStep(${currentStepRef.current}, true, 0);
          }
          true;
        `;
        webViewRef.current?.injectJavaScript(syncScript);
      }
    } catch {
      // Safe ignore
    }
  }, []);

  // Update step forward / backward
  useEffect(() => {
    if (!isReady) return;
    const prev = prevStepIndexRef.current;
    const isForward = currentStepIndex >= prev;
    prevStepIndexRef.current = currentStepIndex;

    const duration = isFastSeeking ? 0 : Math.min(Math.max(intervalSec * 320, 160), 450);
    const script = `window.goToStep && window.goToStep(${currentStepIndex}, ${isForward ? 'true' : 'false'}, ${duration}); true;`;
    webViewRef.current?.injectJavaScript(script);
  }, [currentStepIndex, isReady, intervalSec, isFastSeeking]);

  // Handle Stop / Pause
  useEffect(() => {
    if (!isReady) return;
    if (isStopped || isPaused) {
      webViewRef.current?.injectJavaScript('window.handleStop && window.handleStop(); true;');
    }
  }, [isStopped, isPaused, isReady]);

  // Handle Replay
  useEffect(() => {
    if (!isReady || replayKey === 0) return;
    prevStepIndexRef.current = 0;
    webViewRef.current?.injectJavaScript('window.handleReplay && window.handleReplay(); true;');
  }, [replayKey, isReady]);

  // Update thread thickness dynamically without reloading WebView
  useEffect(() => {
    if (!isReady) return;
    const script = `
      if (window.setThreadThickness) {
        window.setThreadThickness(${thickness}, ${currentStepIndex});
      }
      true;
    `;
    webViewRef.current?.injectJavaScript(script);
  }, [thickness, isReady, currentStepIndex]);

  return (
    <View
      style={{
        width: canvasSize,
        height: canvasSize,
        borderRadius: canvasSize / 2,
        overflow: 'hidden',
        backgroundColor: '#FFFFFF',
      }}
    >
      <WebViewComponent
        ref={webViewRef}
        source={{ html: htmlContent }}
        style={{
          width: canvasSize,
          height: canvasSize,
          backgroundColor: 'transparent',
        }}
        scrollEnabled={false}
        bounces={false}
        showsHorizontalScrollIndicator={false}
        showsVerticalScrollIndicator={false}
        originWhitelist={['*']}
        onMessage={handleMessage}
        javaScriptEnabled={true}
        domStorageEnabled={true}
        overScrollMode="never"
        androidLayerType={Platform.OS === 'android' ? 'hardware' : 'none'}
      />
    </View>
  );
}

export default function VoiceAssistantView({
  art,
  onBack,
  onSessionExpired,
}: VoiceAssistantViewProps) {
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const canvasSize = Math.min(Math.max(Math.round(windowWidth - 76), 240), 300);

  const topPadding = Math.max(insets.top, Platform.OS === 'android' ? 36 : 16);
  const bottomPadding = insets.bottom > 0 ? insets.bottom + 8 : 14;

  const [replayKey, setReplayKey] = useState(0);

  const {
    loading,
    error,
    speechData,
    totalSteps,
    activeStep,
    currentStepIndex,
    progressRatio,
    progressPercent,
    intervalSec,
    countdown,
    isPlaying,
    isPaused,
    isStopped,
    isSpeaking,
    play,
    pause,
    resume,
    stop,
    replay,
    nextStep,
    prevStep,
    incrementInterval,
    decrementInterval,
    jumpToStep,
    reload,
  } = useVoiceAsistance({
    artId: art.art_id,
    onSessionExpired,
  });

  const [isFastSeeking, setIsFastSeeking] = useState(false);
  const fastStepTimerRef = useRef<any>(null);
  const isFastSeekingRef = useRef(false);
  const wasPlayingBeforeSeekRef = useRef(false);
  const currentStepIndexRef = useRef(currentStepIndex);

  useEffect(() => {
    currentStepIndexRef.current = currentStepIndex;
  }, [currentStepIndex]);

  useEffect(() => {
    return () => {
      if (fastStepTimerRef.current) {
        clearTimeout(fastStepTimerRef.current);
        clearInterval(fastStepTimerRef.current);
      }
    };
  }, []);

  const startFastStep = useCallback(
    (direction: 'forward' | 'backward') => {
      if (fastStepTimerRef.current) {
        clearTimeout(fastStepTimerRef.current);
        clearInterval(fastStepTimerRef.current);
        fastStepTimerRef.current = null;
      }

      isFastSeekingRef.current = false;

      // Start long-press detection after 220ms
      fastStepTimerRef.current = setTimeout(() => {
        isFastSeekingRef.current = true;
        setIsFastSeeking(true);
        wasPlayingBeforeSeekRef.current = isPlaying;

        if (isPlaying) {
          pause();
        }

        // Run rapid stepping with +10 / -10 steps per tick for fastest string art viewing
        fastStepTimerRef.current = setInterval(() => {
          const delta = direction === 'forward' ? 10 : -10;
          const current = currentStepIndexRef.current;
          const next =
            direction === 'forward'
              ? Math.min(current + delta, totalSteps - 1)
              : Math.max(current + delta, 0);

          if (next !== current) {
            currentStepIndexRef.current = next;
            jumpToStep(next);
          }
        }, 50);
      }, 200);
    },
    [isPlaying, pause, totalSteps, jumpToStep]
  );

  const stopFastStep = useCallback(
    (direction: 'forward' | 'backward') => {
      if (fastStepTimerRef.current) {
        clearTimeout(fastStepTimerRef.current);
        clearInterval(fastStepTimerRef.current);
        fastStepTimerRef.current = null;
      }

      if (isFastSeekingRef.current) {
        isFastSeekingRef.current = false;
        setIsFastSeeking(false);
        const finalStep = currentStepIndexRef.current;
        jumpToStep(finalStep);

        if (wasPlayingBeforeSeekRef.current) {
          resume();
        }
      } else {
        // Tap / short press: immediately jump forward or backward by 10 steps
        const stepJump = 10;
        const current = currentStepIndexRef.current;
        const next =
          direction === 'forward'
            ? Math.min(current + stepJump, totalSteps - 1)
            : Math.max(current - stepJump, 0);

        currentStepIndexRef.current = next;
        jumpToStep(next);
      }
    },
    [totalSteps, jumpToStep, resume]
  );

  const handleReplay = useCallback(() => {
    setReplayKey((k) => k + 1);
    replay();
  }, [replay]);

  const [threadThickness, setThreadThickness] = useState<string>(art.thread || '0.16 mm');
  const [isThreadDropdownOpen, setIsThreadDropdownOpen] = useState(false);

  const stepsList = useMemo(() => {
    if (!speechData?.steps) return [];
    return speechData.steps.map((s) => ({ from: s.from, to: s.to }));
  }, [speechData]);

  const fromPin = activeStep?.from ?? (currentStepIndex === 0 ? speechData?.start_pin ?? 1 : 1);
  const toPin = activeStep?.to ?? 1;
  const currentStepNum = activeStep?.step ?? currentStepIndex + 1;

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />

      {/* 1. Header Bar */}
      <View style={[styles.header, { paddingTop: topPadding + 8 }]}>
        <TouchableOpacity
          style={[styles.backBtn, Shadows.card]}
          onPress={onBack}
          activeOpacity={0.75}
        >
          <ArrowLeft size={16} color={Colors.text} />
          <Text style={styles.backBtnText}>Studio</Text>
        </TouchableOpacity>

        <View style={styles.headerTitleGroup}>
          <Text style={styles.headerTitle}>Voice Assistant</Text>
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            {art.art_name || 'Hands-Free Weaving'}
          </Text>
        </View>

        <View style={styles.badgeContainer}>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{speechData?.total_pins || art.nails || 240} Pins</Text>
          </View>
        </View>
      </View>

      {/* 2. Loading State */}
      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Preparing voice script...</Text>
        </View>
      ) : error ? (
        /* 3. Error State */
        <View style={styles.centerContainer}>
          <AlertCircle size={44} color="#DC2626" />
          <Text style={styles.errorTitle}>Unable to load voice script</Text>
          <Text style={styles.errorSubtext}>{error}</Text>
          <TouchableOpacity style={[styles.retryBtn, Shadows.card]} onPress={reload}>
            <Text style={styles.retryBtnText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      ) : totalSteps === 0 ? (
        /* 4. Empty Steps State */
        <View style={styles.centerContainer}>
          <AlertCircle size={44} color="#D97706" />
          <Text style={styles.errorTitle}>No Weaving Steps Found</Text>
          <Text style={styles.errorSubtext}>
            Please ensure string art lines have been generated in the Studio first.
          </Text>
          <TouchableOpacity style={[styles.retryBtn, Shadows.card]} onPress={onBack}>
            <Text style={styles.retryBtnText}>Back to Studio</Text>
          </TouchableOpacity>
        </View>
      ) : (
        /* 5. Main Active Assistant Content */
        <ScrollView
          style={styles.scrollArea}
          contentContainerStyle={[styles.contentContainer, { paddingBottom: bottomPadding }]}
          showsVerticalScrollIndicator={false}
        >
          {/* Progress Section */}
          <View style={[styles.progressCard, Shadows.card]}>
            <View style={styles.progressRow}>
              <View style={styles.progressLabelGroup}>
                <Sparkles size={14} color={Colors.primary} />
                <Text style={styles.progressLabel}>Weaving Progress</Text>
              </View>
              <Text style={styles.progressPercentText}>{progressPercent}%</Text>
            </View>

            {/* Progress Bar Track */}
            <View style={styles.progressBarTrack}>
              <View
                style={[
                  styles.progressBarFill,
                  { width: `${Math.max(2, Math.min(100, progressPercent))}%` },
                ]}
              />
            </View>

            <View style={styles.progressFooter}>
              <Text style={styles.progressSubtext}>
                Step {currentStepIndex + 1} of {totalSteps}
              </Text>
              <Text style={styles.bookmarkBadgeText}>
                Bookmark: #{currentStepIndex}
              </Text>
            </View>
          </View>

          {/* String Art Animation Canvas Module */}
          <View style={[styles.animationCard, Shadows.card, { zIndex: 100 }]}>
            <View style={styles.animationHeaderRow}>
              <View style={styles.animationTitleGroup}>
                <Sparkles size={16} color={Colors.primary} />
                <Text style={styles.animationTitle}>String Art Weaving</Text>
              </View>

              {/* Thread Thickness Selection Box Dropdown [0.11, 0.16, 0.19] */}
              <View style={styles.threadDropdownContainer}>
                <TouchableOpacity
                  style={styles.threadDropdownTrigger}
                  onPress={() => setIsThreadDropdownOpen((prev) => !prev)}
                  activeOpacity={0.75}
                >
                  <Text style={styles.threadDropdownTriggerLabel}>Thread</Text>
                  <Text style={styles.threadDropdownTriggerValue}>{threadThickness}</Text>
                  <ChevronDown
                    size={13}
                    color="#78716C"
                    style={{
                      transform: [{ rotate: isThreadDropdownOpen ? '180deg' : '0deg' }],
                    }}
                  />
                </TouchableOpacity>

                {isThreadDropdownOpen && (
                  <View style={[styles.threadDropdownMenu, Shadows.card]}>
                    {THREAD_OPTIONS.map((opt) => {
                      const isSelected = threadThickness === opt;
                      return (
                        <TouchableOpacity
                          key={opt}
                          style={[
                            styles.threadDropdownItem,
                            isSelected && styles.threadDropdownItemActive,
                          ]}
                          onPress={() => {
                            setThreadThickness(opt);
                            setIsThreadDropdownOpen(false);
                          }}
                          activeOpacity={0.7}
                        >
                          <Text
                            style={[
                              styles.threadDropdownItemText,
                              isSelected && styles.threadDropdownItemTextActive,
                            ]}
                          >
                            {opt}
                          </Text>
                          {isSelected && <Check size={12} color={Colors.primary} strokeWidth={2.5} />}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}
              </View>
            </View>

            {/* Circular Animation Frame */}
            <View style={styles.canvasWrapper}>
              <VoiceStringAnimationCanvas
                steps={stepsList}
                currentStepIndex={currentStepIndex}
                totalSteps={totalSteps}
                canvasSize={canvasSize}
                numPins={speechData?.total_pins || art.nails || 240}
                intervalSec={intervalSec}
                isPlaying={isPlaying}
                isPaused={isPaused}
                isStopped={isStopped}
                isFastSeeking={isFastSeeking}
                threadThickness={threadThickness}
                replayKey={replayKey}
              />
            </View>

            {/* Live Status Info Row under Canvas */}
            <View style={styles.animationFooterRow}>
              <View style={styles.animationStepTag}>
                <Text style={styles.animationStepTagLabel}>
                  {isFastSeeking ? 'FAST SCRUBBING (±10)' : 'CURRENT WEAVE'}
                </Text>
                <Text style={styles.animationStepTagValue}>
                  Pin {fromPin} → Pin {toPin}
                </Text>
              </View>
              <View style={styles.animationStats}>
                <Text style={styles.animationStatsText}>
                  Step {currentStepNum} of {totalSteps}
                </Text>
                <Text style={styles.animationStatsSubtext}>
                  {Math.max(0, currentStepIndex + 1)} strings woven
                </Text>
              </View>
            </View>
          </View>

          {/* 3. Control View [ << < (pause/resume) > >> [] ] Div */}
          <View style={[styles.controlsCard, Shadows.card]}>
            {/* 1. Fast Backward (<<) with Long-Press Rapid Scrub */}
            <TouchableOpacity
              style={[styles.controlBtn, currentStepIndex === 0 && styles.controlBtnDisabled]}
              onPressIn={() => startFastStep('backward')}
              onPressOut={() => stopFastStep('backward')}
              disabled={currentStepIndex === 0}
              activeOpacity={0.7}
            >
              <ChevronsLeft
                size={22}
                color={currentStepIndex === 0 ? '#CBD5E1' : Colors.text}
                strokeWidth={2.3}
              />
            </TouchableOpacity>

            {/* 2. Step Backward (<) */}
            <TouchableOpacity
              style={[styles.controlBtn, currentStepIndex === 0 && styles.controlBtnDisabled]}
              onPress={prevStep}
              disabled={currentStepIndex === 0}
              activeOpacity={0.7}
            >
              <ChevronLeft
                size={22}
                color={currentStepIndex === 0 ? '#CBD5E1' : Colors.text}
                strokeWidth={2.3}
              />
            </TouchableOpacity>

            {/* 3. Primary Action Button: (Play / Pause / Resume / Replay) */}
            {isStopped ? (
              /* Replay Button */
              <TouchableOpacity
                style={[styles.primaryActionBtn, styles.replayBtn]}
                onPress={handleReplay}
                activeOpacity={0.8}
              >
                <RotateCcw size={22} color="#FFFFFF" strokeWidth={2.5} />
                <Text style={styles.primaryActionText}>Replay</Text>
              </TouchableOpacity>
            ) : isPlaying ? (
              /* Pause Button */
              <TouchableOpacity
                style={[styles.primaryActionBtn, styles.pauseBtn]}
                onPress={pause}
                activeOpacity={0.8}
              >
                <Pause size={22} color="#FFFFFF" strokeWidth={2.5} />
                <Text style={styles.primaryActionText}>Pause</Text>
              </TouchableOpacity>
            ) : isPaused ? (
              /* Resume Button */
              <TouchableOpacity
                style={[styles.primaryActionBtn, styles.resumeBtn]}
                onPress={resume}
                activeOpacity={0.8}
              >
                <Play size={22} color="#FFFFFF" strokeWidth={2.5} style={{ marginLeft: 2 }} />
                <Text style={styles.primaryActionText}>Resume</Text>
              </TouchableOpacity>
            ) : (
              /* Initial Play Button */
              <TouchableOpacity
                style={[styles.primaryActionBtn, styles.playBtn]}
                onPress={play}
                activeOpacity={0.8}
              >
                <Play size={22} color="#FFFFFF" strokeWidth={2.5} style={{ marginLeft: 2 }} />
                <Text style={styles.primaryActionText}>Play</Text>
              </TouchableOpacity>
            )}

            {/* 4. Step Forward (>) */}
            <TouchableOpacity
              style={[
                styles.controlBtn,
                currentStepIndex >= totalSteps - 1 && styles.controlBtnDisabled,
              ]}
              onPress={nextStep}
              disabled={currentStepIndex >= totalSteps - 1}
              activeOpacity={0.7}
            >
              <ChevronRight
                size={22}
                color={currentStepIndex >= totalSteps - 1 ? '#CBD5E1' : Colors.text}
                strokeWidth={2.3}
              />
            </TouchableOpacity>

            {/* 5. Fast Forward (>>) with Long-Press Rapid Scrub */}
            <TouchableOpacity
              style={[
                styles.controlBtn,
                currentStepIndex >= totalSteps - 1 && styles.controlBtnDisabled,
              ]}
              onPressIn={() => startFastStep('forward')}
              onPressOut={() => stopFastStep('forward')}
              disabled={currentStepIndex >= totalSteps - 1}
              activeOpacity={0.7}
            >
              <ChevronsRight
                size={22}
                color={currentStepIndex >= totalSteps - 1 ? '#CBD5E1' : Colors.text}
                strokeWidth={2.3}
              />
            </TouchableOpacity>

            {/* 6. Stop Button ([]) */}
            <TouchableOpacity
              style={[
                styles.stopBtn,
                (!isPlaying && !isPaused) && styles.controlBtnDisabled,
              ]}
              onPress={stop}
              disabled={!isPlaying && !isPaused}
              activeOpacity={0.7}
            >
              <Square size={17} color={(!isPlaying && !isPaused) ? '#CBD5E1' : '#EF4444'} strokeWidth={2.4} />
            </TouchableOpacity>
          </View>

          {/* 4. Interval Pace Div */}
          <View style={[styles.intervalCard, Shadows.card]}>
            <View style={styles.intervalHeaderRow}>
              <View style={styles.intervalTitleGroup}>
                <Clock size={16} color={Colors.text} />
                <Text style={styles.intervalTitle}>Interval Pace</Text>
              </View>
              <Text style={styles.intervalRangeBadge}>Min 100ms • Max 60s</Text>
            </View>

            {/* Stepper Row: [-]   Number   [+] */}
            <View style={styles.stepperContainer}>
              <TouchableOpacity
                style={[styles.stepperBtn, intervalSec <= 0.1 && styles.stepperBtnDisabled]}
                onPress={decrementInterval}
                disabled={intervalSec <= 0.1}
                activeOpacity={0.7}
              >
                <Minus size={22} color={intervalSec <= 0.1 ? '#CBD5E1' : Colors.text} strokeWidth={2.5} />
              </TouchableOpacity>

              <View style={styles.stepperValueBox}>
                <Text style={styles.stepperMainNumber}>
                  {intervalSec < 1.0 ? `${intervalSec.toFixed(1)}s` : `${intervalSec}s`}
                </Text>
                <Text style={styles.stepperSubtext}>
                  {intervalSec < 1.0 ? `${Math.round(intervalSec * 1000)} ms` : 'seconds per step'}
                </Text>
              </View>

              <TouchableOpacity
                style={[styles.stepperBtn, intervalSec >= 60.0 && styles.stepperBtnDisabled]}
                onPress={incrementInterval}
                disabled={intervalSec >= 60.0}
                activeOpacity={0.7}
              >
                <Plus size={22} color={intervalSec >= 60.0 ? '#CBD5E1' : Colors.text} strokeWidth={2.5} />
              </TouchableOpacity>
            </View>
          </View>

          {/* 5. Steps Count Div */}
          <View style={[styles.heroCard, Shadows.card]}>
            {/* Step Tag */}
            <View style={styles.stepHeaderRow}>
              <View style={styles.stepPill}>
                <Text style={styles.stepPillText}>STEP {currentStepNum}</Text>
              </View>
            </View>

            {/* Big Pin Numbers: 80  ->  213 */}
            <View style={styles.pinTransitionRow}>
              <View style={styles.pinBox}>
                <Text style={styles.pinRoleText}>FROM PIN</Text>
                <Text style={styles.pinNumberText}>{fromPin}</Text>
              </View>

              <View style={styles.pinArrowContainer}>
                <ArrowRight size={32} color={Colors.primary} strokeWidth={2.5} />
              </View>

              <View style={[styles.pinBox, styles.pinBoxDestination]}>
                <Text style={[styles.pinRoleText, styles.pinRoleDestination]}>TO PIN</Text>
                <Text style={[styles.pinNumberText, styles.pinNumberDestination]}>{toPin}</Text>
              </View>
            </View>

            {/* Spoken Speech Display */}
            <View style={[styles.speechBubble, isSpeaking && styles.speechBubbleActive]}>
              <Volume2
                size={18}
                color={isSpeaking ? '#B45309' : '#78716C'}
                strokeWidth={2.2}
              />
              <Text style={[styles.speechText, isSpeaking && styles.speechTextActive]}>
                "{activeStep?.speech || toPin}"
              </Text>
            </View>

            {/* Timer / Status Feedback */}
            <View style={styles.statusRow}>
              {isSpeaking ? (
                <View style={styles.speakingIndicator}>
                  <View style={styles.speakingDot} />
                  <Text style={styles.speakingStatusText}>Speaking now...</Text>
                </View>
              ) : countdown > 0 && isPlaying ? (
                <View style={styles.countdownIndicator}>
                  <Clock size={13} color={Colors.primary} />
                  <Text style={styles.countdownText}>
                    Next step in {countdown}s
                  </Text>
                </View>
              ) : isPaused ? (
                <Text style={styles.pausedStatusText}>Paused at pin {toPin}</Text>
              ) : isStopped ? (
                <Text style={styles.stoppedStatusText}>Stopped. Tap Replay to start over.</Text>
              ) : (
                <Text style={styles.idleStatusText}>Ready to weave</Text>
              )}
            </View>
          </View>

          {/* Quick Helper Tip */}
          <Text style={styles.helperTipText}>
            Keep your phone screen on while weaving. Bookmark is automatically saved to the database on every step.
          </Text>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FAF7F2',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: '#FAF7F2',
    borderBottomWidth: 1,
    borderBottomColor: '#ECE6DC',
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#ECE6DC',
  },
  backBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.text,
  },
  headerTitleGroup: {
    alignItems: 'center',
    flex: 1,
    paddingHorizontal: 8,
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1C1917',
  },
  headerSubtitle: {
    fontSize: 11,
    color: '#78716C',
    marginTop: 1,
  },
  badgeContainer: {
    width: 65,
    alignItems: 'flex-end',
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#B45309',
  },
  scrollArea: {
    flex: 1,
  },
  contentContainer: {
    padding: 16,
    gap: 16,
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    gap: 12,
  },
  loadingText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1C1917',
    marginTop: 8,
  },
  loadingSubtext: {
    fontSize: 13,
    color: '#78716C',
    textAlign: 'center',
  },
  errorTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#991B1B',
    textAlign: 'center',
  },
  errorSubtext: {
    fontSize: 13,
    color: '#78716C',
    textAlign: 'center',
    lineHeight: 18,
  },
  retryBtn: {
    marginTop: 8,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: Colors.primary,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 13,
  },

  // 1. Progress Card
  progressCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#ECE6DC',
  },
  progressRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  progressLabelGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  progressLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1C1917',
  },
  progressPercentText: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.primary,
  },
  progressBarTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: '#F3EFEA',
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: Colors.primary,
    borderRadius: 4,
  },
  progressFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  progressSubtext: {
    fontSize: 11,
    color: '#78716C',
    fontWeight: '500',
  },
  bookmarkBadgeText: {
    fontSize: 11,
    color: '#A8A29E',
  },

  // String Art Animation Module
  animationCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: '#ECE6DC',
    alignItems: 'center',
  },
  animationHeaderRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  animationTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  animationTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1C1917',
  },
  threadDropdownContainer: {
    position: 'relative',
    zIndex: 150,
  },
  threadDropdownTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: '#FAF5EC',
    borderWidth: 1,
    borderColor: '#E8E1D7',
  },
  threadDropdownTriggerLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#8C827A',
  },
  threadDropdownTriggerValue: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1C1917',
  },
  threadDropdownMenu: {
    position: 'absolute',
    top: 32,
    right: 0,
    minWidth: 105,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#ECE6DC',
    overflow: 'hidden',
    zIndex: 300,
    elevation: 10,
  },
  threadDropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#F5F0E8',
  },
  threadDropdownItemActive: {
    backgroundColor: '#FBF8F3',
  },
  threadDropdownItemText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#57534E',
  },
  threadDropdownItemTextActive: {
    color: Colors.primary,
    fontWeight: '700',
  },
  canvasWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FAF7F2',
    borderRadius: 20,
    padding: 10,
    borderWidth: 1,
    borderColor: '#ECE6DC',
  },
  animationFooterRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F5F0E8',
  },
  animationStepTag: {
    flexDirection: 'column',
    gap: 2,
  },
  animationStepTagLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#A8A29E',
    letterSpacing: 0.5,
  },
  animationStepTagValue: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primary,
  },
  animationStats: {
    alignItems: 'flex-end',
    gap: 2,
  },
  animationStatsText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1C1917',
  },
  animationStatsSubtext: {
    fontSize: 10,
    fontWeight: '500',
    color: '#78716C',
  },

  // 2. Hero Pin Card
  heroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#ECE6DC',
    alignItems: 'center',
  },
  stepHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  stepPill: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: '#F3EFEA',
  },
  stepPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#44403C',
    letterSpacing: 0.5,
  },
  pinTransitionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
    marginVertical: 8,
    width: '100%',
  },
  pinBox: {
    flex: 1,
    maxWidth: 125,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: '#FAF7F2',
    borderWidth: 1.5,
    borderColor: '#E7E0D8',
    alignItems: 'center',
  },
  pinBoxDestination: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FCD34D',
  },
  pinRoleText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#78716C',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  pinRoleDestination: {
    color: '#B45309',
  },
  pinNumberText: {
    fontSize: 34,
    fontWeight: '800',
    color: '#1C1917',
  },
  pinNumberDestination: {
    color: '#92400E',
  },
  pinArrowContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  speechBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 16,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 14,
    backgroundColor: '#FAF7F2',
    borderWidth: 1,
    borderColor: '#E7E0D8',
  },
  speechBubbleActive: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
  },
  speechText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#44403C',
  },
  speechTextActive: {
    color: '#B45309',
    fontWeight: '700',
  },
  statusRow: {
    marginTop: 12,
    minHeight: 22,
    justifyContent: 'center',
  },
  speakingIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  speakingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#10B981',
  },
  speakingStatusText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#059669',
  },
  countdownIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  countdownText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.primary,
  },
  pausedStatusText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#D97706',
  },
  stoppedStatusText: {
    fontSize: 12,
    color: '#78716C',
  },
  idleStatusText: {
    fontSize: 12,
    color: '#A8A29E',
  },

  // 3. Interval Card
  intervalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#ECE6DC',
  },
  intervalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  intervalTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  intervalTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1C1917',
  },
  intervalRangeBadge: {
    fontSize: 11,
    color: '#78716C',
    fontWeight: '500',
  },
  stepperContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FAF7F2',
    borderRadius: 14,
    padding: 8,
    marginVertical: 10,
    borderWidth: 1,
    borderColor: '#ECE6DC',
  },
  stepperBtn: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E7E0D8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperBtnDisabled: {
    opacity: 0.35,
    backgroundColor: '#F3EFEA',
  },
  stepperValueBox: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
    paddingHorizontal: 8,
  },
  stepperMainNumber: {
    fontSize: 26,
    fontWeight: '800',
    color: Colors.primary,
    letterSpacing: 0.5,
  },
  stepperSubtext: {
    fontSize: 11,
    fontWeight: '600',
    color: '#78716C',
    marginTop: 1,
  },
  // 4. Controls Card
  controlsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: '#ECE6DC',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  controlBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FAF7F2',
    borderWidth: 1,
    borderColor: '#ECE6DC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlBtnDisabled: {
    opacity: 0.35,
  },
  primaryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
    minWidth: 92,
  },
  playBtn: {
    backgroundColor: Colors.primary,
  },
  pauseBtn: {
    backgroundColor: '#D97706',
  },
  resumeBtn: {
    backgroundColor: '#059669',
  },
  replayBtn: {
    backgroundColor: '#2563EB',
  },
  primaryActionText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.3,
  },

  // Helper Tip
  helperTipText: {
    fontSize: 11,
    color: '#A8A29E',
    textAlign: 'center',
    lineHeight: 16,
    paddingHorizontal: 20,
  },
});
