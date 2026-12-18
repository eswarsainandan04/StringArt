import { useState, useEffect, useRef, useCallback } from 'react';
import * as Speech from 'expo-speech';
import { BACKEND_URL } from '@/utils/config';
import { TokenStorage } from '@/utils/tokenstorage';

export interface SpeechStep {
  step: number;
  from: number;
  to: number;
  speech: string;
  milestone?: boolean;
}

export interface SpeechManifest {
  art_id: string;
  total_steps: number;
  total_pins: number;
  start_pin: number;
  steps: SpeechStep[];
}

export interface UseVoiceAssistantProps {
  artId: string;
  onSessionExpired?: () => void;
}

/**
 * Converts numbers (e.g. 190, 83, 240) into natural spoken English words.
 * Prevents mobile TTS engines from spelling digits individually ("1 9 o" / "one nine oh").
 */
export function numberToWords(n: number): string {
  const ones = [
    '', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
    'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen',
    'seventeen', 'eighteen', 'nineteen',
  ];
  const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

  if (n === 0) return 'zero';
  if (n < 20) return ones[n];
  if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 !== 0 ? ' ' + ones[n % 10] : '');
  if (n < 1000) {
    const rem = n % 100;
    return ones[Math.floor(n / 100)] + ' hundred' + (rem !== 0 ? ' ' + numberToWords(rem) : '');
  }
  if (n < 1000000) {
    const rem = n % 1000;
    return numberToWords(Math.floor(n / 1000)) + ' thousand' + (rem !== 0 ? ' ' + numberToWords(rem) : '');
  }
  return String(n);
}

/**
 * Replaces any digit sequences in the speech phrase with spoken word equivalents.
 * E.g. "190" -> "one hundred ninety"
 * E.g. "Step 100. 210" -> "Step one hundred. two hundred ten"
 */
export function formatSpeechTextForAudio(text: string): string {
  if (!text) return '';
  return text.replace(/\b\d+\b/g, (match) => {
    const parsed = parseInt(match, 10);
    return !isNaN(parsed) ? numberToWords(parsed) : match;
  });
}

export function useVoiceAsistance({ artId, onSessionExpired }: UseVoiceAssistantProps) {
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [speechData, setSpeechData] = useState<SpeechManifest | null>(null);
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(0);
  const [intervalSec, setIntervalSec] = useState<number>(2); // Default 2s
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [isStopped, setIsStopped] = useState<boolean>(false);
  const [countdown, setCountdown] = useState<number>(0);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);

  // Refs for tracking mutable state inside timers/speech callbacks
  const isPlayingRef = useRef<boolean>(false);
  const isPausedRef = useRef<boolean>(false);
  const isStoppedRef = useRef<boolean>(false);
  const currentStepIndexRef = useRef<number>(0);
  const intervalSecRef = useRef<number>(2);
  const speechDataRef = useRef<SpeechManifest | null>(null);
  const timerRef = useRef<any>(null);
  const countdownIntervalRef = useRef<any>(null);

  // Sync state to refs
  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    isPausedRef.current = isPaused;
  }, [isPaused]);

  useEffect(() => {
    isStoppedRef.current = isStopped;
  }, [isStopped]);

  useEffect(() => {
    currentStepIndexRef.current = currentStepIndex;
  }, [currentStepIndex]);

  useEffect(() => {
    intervalSecRef.current = intervalSec;
  }, [intervalSec]);

  useEffect(() => {
    speechDataRef.current = speechData;
  }, [speechData]);

  // Clean up timers and speech synthesis on unmount
  useEffect(() => {
    return () => {
      clearAllTimers();
      Speech.stop();
    };
  }, []);

  const clearAllTimers = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    setCountdown(0);
  };

  // Helper to persist bookmark and interval to database
  const syncActionToDatabase = useCallback(
    async (bookmarkVal?: number, intervalVal?: number) => {
      try {
        const token = await TokenStorage.getAccessToken();
        if (!token) return;

        const body: Record<string, any> = { art_id: artId };
        if (typeof bookmarkVal === 'number') body.bookmark = bookmarkVal;
        if (typeof intervalVal === 'number') body.interval = intervalVal;

        await fetch(`${BACKEND_URL}/api/speech/action`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(body),
        });
      } catch (err) {
        console.warn('[VOICE] Failed to sync action with backend:', err);
      }
    },
    [artId]
  );

  // Load voice speech data from GET /api/speech/play
  const loadSpeechData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const token = await TokenStorage.getAccessToken();
      if (!token) {
        onSessionExpired?.();
        return;
      }

      const response = await fetch(`${BACKEND_URL}/api/speech/play?art_id=${encodeURIComponent(artId)}`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.status === 401) {
        onSessionExpired?.();
        return;
      }

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson.detail || 'Failed to load voice assistance data');
      }

      const data = await response.json();
      const manifest: SpeechManifest = data.speech || {
        art_id: artId,
        total_steps: 0,
        total_pins: 240,
        start_pin: 1,
        steps: [],
      };

      if (manifest.steps) {
        const total = manifest.total_steps || manifest.steps.length;
        manifest.steps.forEach((s, idx) => {
          delete s.milestone;
          if (idx > 0 && idx < total - 1 && s.speech && s.speech.startsWith('Step ')) {
            const parts = s.speech.split('. ');
            if (parts.length > 1) {
              s.speech = parts.slice(1).join('. ');
            }
          }
        });
      }

      setSpeechData(manifest);
      speechDataRef.current = manifest;

      const serverBookmark = typeof data.bookmark === 'number' ? data.bookmark : 0;
      const initialIndex = Math.min(Math.max(serverBookmark, 0), Math.max((manifest.steps?.length || 1) - 1, 0));
      setCurrentStepIndex(initialIndex);
      currentStepIndexRef.current = initialIndex;

      const serverInterval =
        typeof data.interval === 'number' && data.interval >= 0.1
          ? Math.max(0.1, Math.min(60.0, data.interval))
          : 2.0;
      setIntervalSec(serverInterval);
      intervalSecRef.current = serverInterval;
    } catch (err: any) {
      console.error('[VOICE] Error loading voice data:', err);
      setError(err.message || 'Network error loading voice data');
    } finally {
      setLoading(false);
    }
  }, [artId, onSessionExpired]);

  useEffect(() => {
    if (artId) {
      loadSpeechData();
    }
  }, [artId, loadSpeechData]);

  // Execute single spoken step and trigger interval countdown before advancing
  const executeStep = useCallback((stepIdx: number) => {
    clearAllTimers();

    const data = speechDataRef.current;
    if (!data || !data.steps || data.steps.length === 0) return;

    if (stepIdx >= data.steps.length) {
      // Finished all steps
      setIsPlaying(false);
      setIsPaused(false);
      setIsStopped(true);
      setIsSpeaking(false);
      Speech.speak('String art complete! Great job.', {
        language: 'en-US',
        rate: 0.95,
      });
      return;
    }

    const currentStep = data.steps[stepIdx];
    setCurrentStepIndex(stepIdx);
    currentStepIndexRef.current = stepIdx;

    // Sync current bookmark to backend
    syncActionToDatabase(stepIdx);

    setIsSpeaking(true);

    let rawPhrase = currentStep.speech || String(currentStep.to);
    if (stepIdx > 0 && stepIdx < (data.steps.length - 1) && rawPhrase.startsWith('Step ')) {
      const parts = rawPhrase.split('. ');
      if (parts.length > 1) {
        rawPhrase = parts.slice(1).join('. ');
      }
    }
    const spokenPhrase = formatSpeechTextForAudio(rawPhrase);

    Speech.stop();
    Speech.speak(spokenPhrase, {
      language: 'en-US',
      pitch: 1.0,
      rate: 0.92,
      onDone: () => {
        setIsSpeaking(false);
        handleStepCompleted(stepIdx);
      },
      onError: () => {
        setIsSpeaking(false);
        handleStepCompleted(stepIdx);
      },
    });
  }, [syncActionToDatabase]);

  // After speaking finishes, count down interval then advance
  const handleStepCompleted = (completedIdx: number) => {
    if (!isPlayingRef.current || isPausedRef.current || isStoppedRef.current) {
      return;
    }

    const waitDuration = intervalSecRef.current;
    const waitDurationMs = Math.max(100, Math.round(waitDuration * 1000));
    setCountdown(waitDuration);

    let remaining = waitDuration;
    if (waitDuration >= 1.0) {
      countdownIntervalRef.current = setInterval(() => {
        remaining -= 1;
        if (remaining >= 0) {
          setCountdown(Math.round(remaining));
        } else {
          if (countdownIntervalRef.current) {
            clearInterval(countdownIntervalRef.current);
            countdownIntervalRef.current = null;
          }
        }
      }, 1000);
    }

    timerRef.current = setTimeout(() => {
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
        countdownIntervalRef.current = null;
      }
      setCountdown(0);

      if (isPlayingRef.current && !isPausedRef.current && !isStoppedRef.current) {
        const nextIdx = completedIdx + 1;
        executeStep(nextIdx);
      }
    }, waitDurationMs);
  };

  // Play / Start
  const play = useCallback(() => {
    setIsPlaying(true);
    setIsPaused(false);
    setIsStopped(false);
    executeStep(currentStepIndexRef.current);
  }, [executeStep]);

  // Pause
  const pause = useCallback(() => {
    clearAllTimers();
    Speech.stop();
    setIsPlaying(false);
    setIsPaused(true);
    setIsSpeaking(false);
  }, []);

  // Resume
  const resume = useCallback(() => {
    setIsPlaying(true);
    setIsPaused(false);
    setIsStopped(false);
    executeStep(currentStepIndexRef.current);
  }, [executeStep]);

  // Stop
  const stop = useCallback(() => {
    clearAllTimers();
    Speech.stop();
    setIsPlaying(false);
    setIsPaused(false);
    setIsStopped(true);
    setIsSpeaking(false);
  }, []);

  // Replay (Resets to bookmark 0 and starts fresh)
  const replay = useCallback(() => {
    clearAllTimers();
    Speech.stop();
    setCurrentStepIndex(0);
    currentStepIndexRef.current = 0;
    setIsPlaying(true);
    setIsPaused(false);
    setIsStopped(false);
    setIsSpeaking(false);
    syncActionToDatabase(0);
    executeStep(0);
  }, [executeStep, syncActionToDatabase]);

  // Next Step (>>)
  const nextStep = useCallback(() => {
    const data = speechDataRef.current;
    if (!data || !data.steps) return;

    clearAllTimers();
    Speech.stop();

    const newIdx = Math.min(currentStepIndexRef.current + 1, data.steps.length - 1);
    setCurrentStepIndex(newIdx);
    currentStepIndexRef.current = newIdx;
    syncActionToDatabase(newIdx);

    if (isPlayingRef.current && !isPausedRef.current) {
      executeStep(newIdx);
    }
  }, [executeStep, syncActionToDatabase]);

  // Previous Step (<<)
  const prevStep = useCallback(() => {
    clearAllTimers();
    Speech.stop();

    const newIdx = Math.max(currentStepIndexRef.current - 1, 0);
    setCurrentStepIndex(newIdx);
    currentStepIndexRef.current = newIdx;
    syncActionToDatabase(newIdx);

    if (isPlayingRef.current && !isPausedRef.current) {
      executeStep(newIdx);
    }
  }, [executeStep, syncActionToDatabase]);

  // Update Interval Setting (minimum 0.1s / 100ms, maximum 60.0s)
  const changeInterval = useCallback(
    (seconds: number) => {
      const sanitized = Math.max(0.1, Math.min(60.0, Math.round(seconds * 10) / 10));
      setIntervalSec(sanitized);
      intervalSecRef.current = sanitized;
      syncActionToDatabase(undefined, sanitized);
    },
    [syncActionToDatabase]
  );

  // Stepper increment: +0.1 when < 1.0s, +1.0 when >= 1.0s (max 60.0s)
  const incrementInterval = useCallback(() => {
    let next: number;
    if (intervalSecRef.current < 0.95) {
      next = Math.round((intervalSecRef.current + 0.1) * 10) / 10;
    } else {
      next = Math.round(intervalSecRef.current + 1.0);
    }
    changeInterval(Math.min(60.0, next));
  }, [changeInterval]);

  // Stepper decrement: -0.1 when <= 1.05s, -1.0 when > 1.05s (min 0.1s / 100ms)
  const decrementInterval = useCallback(() => {
    let next: number;
    if (intervalSecRef.current <= 1.05) {
      next = Math.round((intervalSecRef.current - 0.1) * 10) / 10;
    } else {
      next = Math.round(intervalSecRef.current - 1.0);
    }
    changeInterval(Math.max(0.1, next));
  }, [changeInterval]);

  // Jump to specific step
  const jumpToStep = useCallback(
    (targetStep: number) => {
      const data = speechDataRef.current;
      if (!data || !data.steps) return;

      clearAllTimers();
      Speech.stop();

      const newIdx = Math.max(0, Math.min(targetStep, data.steps.length - 1));
      setCurrentStepIndex(newIdx);
      currentStepIndexRef.current = newIdx;
      syncActionToDatabase(newIdx);

      if (isPlayingRef.current && !isPausedRef.current) {
        executeStep(newIdx);
      }
    },
    [executeStep, syncActionToDatabase]
  );

  // Active step object
  const totalSteps = speechData?.steps?.length || 0;
  const activeStep: SpeechStep | null =
    speechData && speechData.steps && speechData.steps.length > 0 && currentStepIndex < speechData.steps.length
      ? speechData.steps[currentStepIndex]
      : null;

  // Progress Calculation: (bookmark / total_steps) * 100
  const progressRatio = totalSteps > 0 ? (currentStepIndex + 1) / totalSteps : 0;
  const progressPercent = Math.min(100, Math.max(0, Math.round(progressRatio * 100)));

  return {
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
    changeInterval,
    incrementInterval,
    decrementInterval,
    jumpToStep,
    reload: loadSpeechData,
  };
}
