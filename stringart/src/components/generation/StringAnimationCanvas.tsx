import React, {
  useRef,
  useMemo,
  forwardRef,
  useImperativeHandle,
  useCallback,
} from 'react';
import { View, StyleSheet, Platform } from 'react-native';
import { WebView } from 'react-native-webview';
import { parseGCodeToSequence, parseThreadThickness } from '@/utils/gcodeParser';

const WebViewComponent = WebView as any;

export interface StringAnimationHandle {
  pause: () => void;
  resume: () => void;
  togglePause: () => void;
  stop: () => void;
  replay: () => void;
}

export interface StringAnimationCanvasProps {
  /** CNC G-Code string (.nc) containing step sequence */
  gcode: string;
  /** Diameter of circular canvas hoop (pixels) */
  canvasSize: number;
  /** Number of physical pins around perimeter (default: 240) */
  numPins?: number;
  /** Thread thickness e.g. "0.16 mm" or 0.16 */
  threadThickness?: string | number;
  /** Called periodically with animation progress */
  onProgress?: (currentLine: number, totalLines: number, percentage: number) => void;
  /** Called when string animation finishes 100% of lines */
  onComplete?: () => void;
  /** When true, renders all lines instantly without step-by-step animation */
  renderCompletedInstantly?: boolean;
}

export const StringAnimationCanvas = forwardRef<StringAnimationHandle, StringAnimationCanvasProps>(
  (
    {
      gcode,
      canvasSize,
      numPins = 240,
      threadThickness = '0.16 mm',
      onProgress,
      onComplete,
      renderCompletedInstantly = false,
    },
    ref
  ) => {
    const webViewRef = useRef<WebView>(null);
    const isPausedRef = useRef(false);

    // Keep callback refs stable to prevent re-render cascades
    const onProgressRef = useRef(onProgress);
    onProgressRef.current = onProgress;
    const onCompleteRef = useRef(onComplete);
    onCompleteRef.current = onComplete;

    // 1. Parse pin sequence from G-Code
    const sequence = useMemo(() => {
      return parseGCodeToSequence(gcode, numPins);
    }, [gcode, numPins]);

    const thickness = parseThreadThickness(threadThickness);

    // 2. Generate HTML matching string_art_savegcode_implemented (1).html exactly
    const htmlContent = useMemo(() => {
      const seqJson = JSON.stringify(sequence);
      const size = Math.round(canvasSize);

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
    }
    #artCanvas {
      display: block;
      width: ${size}px;
      height: ${size}px;
      background: transparent;
    }
  </style>
</head>
<body>
  <canvas id="artCanvas" width="${size}" height="${size}"></canvas>
  <script>
    (function() {
      const canvas = document.getElementById('artCanvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const size = ${size};
      const numPins = ${numPins};
      const sequence = ${seqJson};
      const totalLines = Math.max(0, sequence.length - 1);
      const FIXED_OPACITY = 0.98;
      const FIXED_THICKNESS = ${thickness};
      const CHUNK_SIZE = 30;

      let pins = [];
      let currentLine = 0;
      let isPaused = false;
      let animTimer = null;

      // 1. Calculate pins (matching calculatePins() from reference HTML)
      function calculatePins() {
        pins = [];
        const r = Math.max(1, size / 2 - 2);
        const cx = size / 2;
        const cy = size / 2;
        for (let i = 0; i < numPins; i++) {
          const a = (i * 2 * Math.PI) / numPins;
          pins.push({
            x: cx + r * Math.cos(a),
            y: cy + r * Math.sin(a)
          });
        }
      }

      // 2. Redraw background board and pins (matching reference HTML redrawCanvas())
      function redrawBase() {
        ctx.clearRect(0, 0, size, size);

        // White circular background
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, size / 2 - 2, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();

        // Hoop boundary outline
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, size / 2 - 2, 0, Math.PI * 2);
        ctx.strokeStyle = '#3a3a55';
        ctx.lineWidth = 2;
        ctx.stroke();

        // 240 Perimeter Pins
        ctx.fillStyle = '#9ca3af';
        const pR = 1.5;
        for (let p of pins) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, pR, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 3. Process Chunk of Lines (matching processChunk() from reference HTML)
      function processChunk() {
        if (isPaused) return;

        if (currentLine >= totalLines) {
          notifyDone();
          return;
        }

        ctx.strokeStyle = 'rgba(0,0,0,' + FIXED_OPACITY + ')';
        ctx.lineWidth = FIXED_THICKNESS * (size / 500);

        let prevIdx = sequence[currentLine];
        const targetLine = Math.min(currentLine + CHUNK_SIZE, totalLines);

        for (let i = currentLine; i < targetLine; i++) {
          const nextIdx = sequence[i + 1];
          if (pins[prevIdx] && pins[nextIdx]) {
            ctx.beginPath();
            ctx.moveTo(pins[prevIdx].x, pins[prevIdx].y);
            ctx.lineTo(pins[nextIdx].x, pins[nextIdx].y);
            ctx.stroke();
          }
          prevIdx = nextIdx;
        }

        currentLine = targetLine;
        const pct = Math.round((currentLine / totalLines) * 100);

        // Send progress event
        sendToRN({
          type: 'PROGRESS',
          currentLine: currentLine,
          totalLines: totalLines,
          pct: pct
        });

        if (currentLine < totalLines) {
          animTimer = setTimeout(processChunk, 16);
        } else {
          notifyDone();
        }
      }

      function notifyDone() {
        sendToRN({
          type: 'DONE',
          currentLine: totalLines,
          totalLines: totalLines,
          pct: 100
        });
      }

      function sendToRN(data) {
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(JSON.stringify(data));
        }
      }

      // External command receiver from React Native
      window.handleRNCommand = function(cmd) {
        if (cmd === 'PAUSE') {
          isPaused = true;
          if (animTimer) clearTimeout(animTimer);
        } else if (cmd === 'RESUME') {
          if (isPaused) {
            isPaused = false;
            processChunk();
          }
        } else if (cmd === 'STOP') {
          isPaused = true;
          if (animTimer) clearTimeout(animTimer);
          // Draw all remaining lines instantly
          ctx.strokeStyle = 'rgba(0,0,0,' + FIXED_OPACITY + ')';
          ctx.lineWidth = FIXED_THICKNESS * (size / 500);
          let prevIdx = sequence[currentLine];
          for (let i = currentLine; i < totalLines; i++) {
            const nextIdx = sequence[i + 1];
            if (pins[prevIdx] && pins[nextIdx]) {
              ctx.beginPath();
              ctx.moveTo(pins[prevIdx].x, pins[prevIdx].y);
              ctx.lineTo(pins[nextIdx].x, pins[nextIdx].y);
              ctx.stroke();
            }
            prevIdx = nextIdx;
          }
          currentLine = totalLines;
          notifyDone();
        } else if (cmd === 'REPLAY') {
          if (animTimer) clearTimeout(animTimer);
          currentLine = 0;
          isPaused = false;
          redrawBase();
          processChunk();
        }
      };

      // Initial start
      calculatePins();
      redrawBase();
      if (${renderCompletedInstantly ? 'true' : 'false'}) {
        ctx.strokeStyle = 'rgba(0,0,0,' + FIXED_OPACITY + ')';
        ctx.lineWidth = FIXED_THICKNESS * (size / 500);
        let prevIdx = sequence[0];
        for (let i = 0; i < totalLines; i++) {
          const nextIdx = sequence[i + 1];
          if (pins[prevIdx] && pins[nextIdx]) {
            ctx.beginPath();
            ctx.moveTo(pins[prevIdx].x, pins[prevIdx].y);
            ctx.lineTo(pins[nextIdx].x, pins[nextIdx].y);
            ctx.stroke();
          }
          prevIdx = nextIdx;
        }
        currentLine = totalLines;
        notifyDone();
      } else if (totalLines > 0) {
        animTimer = setTimeout(processChunk, 50);
      }
    })();
  </script>
</body>
</html>`;
    }, [sequence, canvasSize, numPins, thickness, renderCompletedInstantly]);

    // Message handler from WebView
    const handleMessage = useCallback((event: any) => {
      try {
        const data = JSON.parse(event.nativeEvent.data);
        if (data.type === 'PROGRESS') {
          if (onProgressRef.current) {
            onProgressRef.current(data.currentLine, data.totalLines, data.pct);
          }
        } else if (data.type === 'DONE') {
          if (onProgressRef.current) {
            onProgressRef.current(data.totalLines, data.totalLines, 100);
          }
          if (onCompleteRef.current) {
            onCompleteRef.current();
          }
        }
      } catch (err) {
        // Safe ignore
      }
    }, []);

    // Send control commands to WebView
    const sendCommand = useCallback((cmd: string) => {
      const script = `window.handleRNCommand && window.handleRNCommand('${cmd}'); true;`;
      webViewRef.current?.injectJavaScript(script);
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        pause: () => {
          isPausedRef.current = true;
          sendCommand('PAUSE');
        },
        resume: () => {
          isPausedRef.current = false;
          sendCommand('RESUME');
        },
        togglePause: () => {
          if (isPausedRef.current) {
            isPausedRef.current = false;
            sendCommand('RESUME');
          } else {
            isPausedRef.current = true;
            sendCommand('PAUSE');
          }
        },
        stop: () => {
          sendCommand('STOP');
        },
        replay: () => {
          isPausedRef.current = false;
          sendCommand('REPLAY');
        },
      }),
      [sendCommand]
    );

    return (
      <View
        style={[
          styles.container,
          {
            width: canvasSize,
            height: canvasSize,
            borderRadius: canvasSize / 2,
          },
        ]}
      >
        <WebViewComponent
          ref={webViewRef}
          source={{ html: htmlContent }}
          style={[
            styles.webview,
            {
              width: canvasSize,
              height: canvasSize,
            },
          ]}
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
);

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  webview: {
    backgroundColor: 'transparent',
  },
});
