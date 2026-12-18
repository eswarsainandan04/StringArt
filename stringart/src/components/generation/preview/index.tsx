import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  Platform,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import {
  ArrowLeft,
  Home,
  Sparkles,
  Palette,
  RotateCcw,
  Coins,
} from 'lucide-react-native';
import { Colors, Shadows } from '@/constants/theme';
import { CreatedArt } from '@/hooks/useStringGeneration';
import { StringAnimationCanvas } from '../StringAnimationCanvas';

export interface StringArtPreviewProps {
  art: CreatedArt;
  gcode: string;
  lines: number;
  nails?: number;
  thread: string;
  canvasSize?: number;
  wallet: number | null;
  isUnlocking?: boolean;
  onTryAnother: () => void;
  onUnlock: () => void;
  onBack: () => void;
  onNavigateBilling?: () => void;
}

export default function StringArtPreview({
  art,
  gcode,
  lines,
  nails,
  thread,
  canvasSize: customCanvasSize,
  wallet,
  isUnlocking = false,
  onTryAnother,
  onUnlock,
  onBack,
  onNavigateBilling,
}: StringArtPreviewProps) {
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();

  const topPadding = Math.max(insets.top, Platform.OS === 'android' ? 36 : 16);
  const bottomPadding = (insets.bottom > 0 ? insets.bottom : 0) + 90;

  // Responsive circular canvas sizing matching index.tsx exactly
  const availableWidth = windowWidth - 36;
  const availableHeight = windowHeight - topPadding - bottomPadding - 240;
  const canvasSize = customCanvasSize || Math.min(360, Math.min(availableWidth, availableHeight));
  const hoopSize = canvasSize + 24;

  const handleUnlockPress = () => {
    if (isUnlocking) return;
    if (wallet !== null && wallet < 1) {
      Alert.alert(
        'Insufficient credits',
        'You do not have enough credits to unlock this string art project. Please recharge your wallet.',
        [
          { text: 'Cancel', style: 'cancel' },
          ...(onNavigateBilling
            ? [{ text: 'Buy Credits', onPress: onNavigateBilling }]
            : []),
        ]
      );
      return;
    }
    onUnlock();
  };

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
          bounces={false}
        >
          {/* 1. TOP SECTION: Back Button, Breadcrumb, Parameters */}
          <View style={styles.topSection}>
            {/* Top Bar: Back Button & Credits Showcase */}
            <View style={styles.topBar}>
              <TouchableOpacity
                style={[styles.backBtn, Shadows.card]}
                onPress={onBack}
                activeOpacity={0.8}
                disabled={isUnlocking}
              >
                <ArrowLeft size={16} color={Colors.text} />
                <Text style={styles.backBtnText}>Back</Text>
              </TouchableOpacity>

              {/* Buy Credits Pill */}
              <TouchableOpacity
                style={styles.creditsPill}
                onPress={() => onNavigateBilling && onNavigateBilling()}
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

            {/* Parameters Section: Pins & Thread Pill */}
            <View style={styles.parametersRow}>
              <View style={styles.threadRow}>
                <Text style={styles.threadLabel}>Thread</Text>
                <View style={styles.threadPillsContainer}>
                  {['0.11 mm', '0.16 mm', '0.19 mm'].map((tVal) => {
                    const isSelected = (thread || '0.16 mm') === tVal;
                    return (
                      <View
                        key={tVal}
                        style={[
                          styles.threadPill,
                          isSelected && styles.threadPillActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.threadPillText,
                            isSelected && styles.threadPillTextActive,
                          ]}
                        >
                          {tVal}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </View>
            </View>
          </View>

          {/* 2. CENTER SECTION: Circular String Art Hoop / Frame */}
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
                  {/* Canvas Interior Area: Renders String Art Animation from G-Code */}
                  <View
                    style={[
                      styles.canvasInterior,
                      {
                        width: canvasSize,
                        height: canvasSize,
                        borderRadius: canvasSize / 2,
                      },
                    ]}
                  >
                    {gcode ? (
                      <StringAnimationCanvas
                        gcode={gcode}
                        canvasSize={canvasSize}
                        numPins={nails || art.nails || 240}
                        threadThickness={thread || '0.16 mm'}
                        renderCompletedInstantly={true}
                      />
                    ) : (
                      <View style={styles.loadingBox}>
                        <ActivityIndicator size="large" color={Colors.primary} />
                        <Text style={styles.loadingText}>Rendering preview...</Text>
                      </View>
                    )}
                  </View>
                </View>
              </View>
            </View>
          </View>

          {/* 3. BOTTOM SECTION: Anchored Action Buttons [ Try Another ] [ Unlock (1 Credit) ] */}
          <View style={styles.bottomSection}>
            <View style={styles.actionsRow}>
              {/* Try Another Button - Same position and styling as Gallery */}
              <TouchableOpacity
                style={[styles.actionBtn, Shadows.card]}
                onPress={onTryAnother}
                activeOpacity={0.8}
                disabled={isUnlocking}
              >
                <RotateCcw size={18} color={Colors.text} />
                <Text style={styles.actionBtnText}>Try Another</Text>
              </TouchableOpacity>

              {/* Unlock Button - Same position and orange styling as Generate */}
              <TouchableOpacity
                style={[styles.actionBtn, styles.actionBtnPrimary, Shadows.card]}
                onPress={handleUnlockPress}
                activeOpacity={0.8}
                disabled={isUnlocking}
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
            </View>
          </View>
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safeContainer: {
    flex: 1,
    backgroundColor: '#FAF7F2',
  },
  screenWrapper: {
    flex: 1,
  },
  scrollContainer: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    flexGrow: 1,
    justifyContent: 'space-between',
  },
  topSection: {
    width: '100%',
    paddingBottom: 4,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E8E2D8',
    gap: 6,
  },
  backBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1C1917',
  },
  creditsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FAF7F2',
    borderWidth: 1,
    borderColor: '#E6DECE',
    borderRadius: 20,
    paddingVertical: 4,
    paddingHorizontal: 8,
    gap: 5,
  },
  creditsCount: {
    fontSize: 12,
    fontWeight: '700',
    color: '#8A660C',
  },
  creditsAddBadge: {
    backgroundColor: '#8A660C',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  creditsAddText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  breadcrumbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    gap: 6,
  },
  breadcrumbItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  breadcrumbText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#78716C',
  },
  breadcrumbActiveText: {
    color: Colors.primary,
    fontWeight: '700',
    maxWidth: 140,
  },
  breadcrumbSlash: {
    fontSize: 12,
    color: '#D6D3D1',
    fontWeight: '400',
  },
  parametersRow: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#E8E2D8',
    marginBottom: 8,
  },
  threadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  threadLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1C1917',
    width: 52,
    letterSpacing: 0.3,
  },
  threadPillsContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    justifyContent: 'flex-end',
  },
  threadPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: '#F5F3EF',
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
    color: '#6B655D',
  },
  threadPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  centerSection: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 8,
  },
  hoopWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  hoopCircle: {
    backgroundColor: '#1C1917',
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#1C1917',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.15,
        shadowRadius: 16,
      },
      android: {
        elevation: 8,
      },
      web: {
        boxShadow: '0 8px 24px rgba(28,25,23,0.15)',
      },
    }),
  },
  pinPerimeterRing: {
    backgroundColor: '#FAF7F2',
    borderWidth: 1,
    borderColor: '#D4CBBF',
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  canvasInterior: {
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  loadingBox: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  loadingText: {
    fontSize: 12,
    color: '#78716C',
  },
  bottomSection: {
    width: '100%',
    paddingTop: 10,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  actionBtn: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E8E2D8',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  actionBtnPrimary: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  actionBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1C1917',
  },
});
