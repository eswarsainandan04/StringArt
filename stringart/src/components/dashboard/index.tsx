import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  Platform,
  StatusBar as RNStatusBar,
  Image,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useSafeAreaInsets, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import {
  Sparkles,
  Coins,
  Mic,
  FileText,
  Palette,
  Layers,
  ArrowRight,
  CheckCircle2,
  Clock,
} from 'lucide-react-native';
import { Colors, Shadows } from '@/constants/theme';
import Navbar, { NavTab } from '@/components/navbar';
import CreatePopup from '@/components/generation/CreatePopup';
import { CreatedArt } from '@/hooks/useStringGeneration';
import { useHomePage } from '@/hooks/useHomePage';
import { useWallet } from '@/hooks/useWallet';
import { BACKEND_URL } from '@/utils/config';

interface DashboardProps {
  onNavigateTab: (tab: NavTab) => void;
  onNavigateGeneration?: (art: CreatedArt) => void;
  onOpenVoice?: (art: CreatedArt) => void;
  onOpenInstructions?: (art: CreatedArt) => void;
  onLogout?: () => void;
}

export default function Dashboard({
  onNavigateTab,
  onNavigateGeneration,
  onOpenVoice,
  onOpenInstructions,
  onLogout,
}: DashboardProps) {
  const [isCreatePopupOpen, setIsCreatePopupOpen] = useState(false);

  const {
    user,
    stats,
    completedArts,
    loading,
    refreshing,
    refresh,
  } = useHomePage(onLogout);

  const { wallet, refreshWallet } = useWallet();

  const handleUploadGenerate = () => {
    setIsCreatePopupOpen(true);
  };

  const insets = useSafeAreaInsets();
  const topPadding =
    Math.max(
      insets.top,
      Platform.OS === 'android' ? (RNStatusBar.currentHeight || 28) : 0
    ) + 10;
  const bottomPadding = (insets.bottom > 0 ? insets.bottom : 0) + 84;

  const formatDateTime = (dateStr?: string | null) => {
    if (!dateStr) return null;
    try {
      const d = new Date(dateStr);
      const dateFormatted = d.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
      const timeFormatted = d.toLocaleTimeString(undefined, {
        hour: '2-digit',
        minute: '2-digit',
      });
      return `${dateFormatted} • ${timeFormatted}`;
    } catch {
      return dateStr;
    }
  };

  return (
    <SafeAreaView style={styles.safeContainer} edges={['top', 'left', 'right']}>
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
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={async () => {
                await Promise.all([refresh(), refreshWallet()]);
              }}
              colors={[Colors.primary]}
              tintColor={Colors.primary}
            />
          }
        >
          {/* 1. TOP HEADER */}
          <View style={styles.topHeader}>
            <View style={styles.brandBadge}>
              <View style={styles.brandIconCircle}>
                <Sparkles size={14} color={Colors.primary} />
              </View>
              <Text style={styles.brandName}>HS Creations</Text>
            </View>

            {/* Buy Credits Pill */}
            <TouchableOpacity
              style={styles.creditsPill}
              onPress={() => onNavigateTab('billing')}
              activeOpacity={0.8}
            >
              <Coins size={14} color="#8A660C" />
              <Text style={styles.creditsCount}>
                {wallet !== null ? `${wallet} ${wallet === 1 ? 'Credit' : 'Credits'}` : '...'}
              </Text>
              <View style={styles.creditsAddBadge}>
                <Text style={styles.creditsAddText}>+ Buy</Text>
              </View>
            </TouchableOpacity>
          </View>

          {/* 2. HERO CARD: CREATE NEW STRING ART */}
          <View style={[styles.heroCard, Shadows.card]}>
            <View style={styles.heroBadgeRow}>
              <View style={styles.pillTag}>
                <Text style={styles.pillTagIcon}>🧵</Text>
                <Text style={styles.pillTagText}>Algorithmic String Studio</Text>
              </View>
              <View style={styles.creditCostBadge}>
                <Text style={styles.creditCostText}>1 Credit / Art</Text>
              </View>
            </View>

            <View style={styles.heroTextGroup}>
              <Text style={styles.heroTitle}>Create New String Art</Text>
              <Text style={styles.heroSubtitle}>
                Upload any portrait or image. Our engine calculates optimal greedy pins and
                generates your knitting sequence.
              </Text>
            </View>

            <TouchableOpacity
              style={[styles.heroActionBtn, Shadows.button]}
              onPress={handleUploadGenerate}
              activeOpacity={0.88}
            >
              <Sparkles size={16} color="#FFFFFF" />
              <Text style={styles.heroActionBtnText}>Upload Image & Generate</Text>
            </TouchableOpacity>
          </View>

          {/* 3. THREE INDIVIDUAL STATS DATA CARDS */}
          <View style={styles.statsCardsRow}>
            {/* Card 1: Total Arts */}
            <View style={[styles.individualStatCard, Shadows.card]}>
              <View style={[styles.statIconBadge, styles.statTotalBg]}>
                <Palette size={16} color="#78716C" />
              </View>
              <Text style={styles.statNumber}>{stats.total_arts}</Text>
              <Text style={styles.statLabel}>Total Arts</Text>
            </View>

            {/* Card 2: Completed Arts */}
            <View style={[styles.individualStatCard, Shadows.card]}>
              <View style={[styles.statIconBadge, styles.statCompletedBg]}>
                <CheckCircle2 size={16} color="#059669" />
              </View>
              <Text style={[styles.statNumber, { color: '#059669' }]}>
                {stats.completed_arts}
              </Text>
              <Text style={styles.statLabel}>Completed</Text>
            </View>

            {/* Card 3: Pending Arts */}
            <View style={[styles.individualStatCard, Shadows.card]}>
              <View style={[styles.statIconBadge, styles.statPendingBg]}>
                <Clock size={16} color="#D97706" />
              </View>
              <Text style={[styles.statNumber, { color: '#D97706' }]}>
                {stats.pending_arts}
              </Text>
              <Text style={styles.statLabel}>Pending</Text>
            </View>
          </View>

          {/* 4. RECENT COMPLETED ARTWORKS (LATEST 5) */}
          <View style={styles.sectionHeaderRow}>
            <View>
              <Text style={styles.sectionTitle}>Your Artworks</Text>
              <Text style={styles.sectionSubtitle}>Latest 5 generated projects</Text>
            </View>
            <TouchableOpacity
              onPress={() => onNavigateTab('myarts')}
              style={styles.viewAllBtn}
              activeOpacity={0.7}
            >
              <Text style={styles.viewAllText}>
                View All ({stats.total_arts || stats.completed_arts})
              </Text>
              <ArrowRight size={13} color={Colors.primary} />
            </TouchableOpacity>
          </View>

          {loading && completedArts.length === 0 ? (
            <View style={[styles.loadingBox, Shadows.card]}>
              <ActivityIndicator size="small" color={Colors.primary} />
              <Text style={styles.loadingText}>Loading artworks...</Text>
            </View>
          ) : completedArts.length === 0 ? (
            <View style={[styles.emptyCard, Shadows.card]}>
              <View style={styles.emptyIconCircle}>
                <Sparkles size={24} color="#8A660C" />
              </View>
              <Text style={styles.emptyTitle}>No Completed Arts Yet</Text>
              <Text style={styles.emptySubtitle}>
                Upload a portrait or image above to generate your first string art sequence with voice guidance and PDF instructions.
              </Text>
              <TouchableOpacity
                style={[styles.emptyActionBtn, Shadows.card]}
                onPress={handleUploadGenerate}
                activeOpacity={0.85}
              >
                <Sparkles size={14} color="#FFFFFF" />
                <Text style={styles.emptyActionBtnText}>Create String Art</Text>
              </TouchableOpacity>
            </View>
          ) : (
            completedArts.slice(0, 5).map((item) => {
              const rawThumb = item.image_url;
              const fullThumb = rawThumb
                ? rawThumb.startsWith('http://') || rawThumb.startsWith('https://')
                  ? rawThumb
                  : `${BACKEND_URL}${rawThumb}`
                : null;

              const dateDisplay = formatDateTime(item.updated_at || item.created_at);

              return (
                <View key={item.art_id} style={[styles.artCard, Shadows.card]}>
                  <View style={styles.artCardTop}>
                    <View style={styles.artPreviewCircle}>
                      {fullThumb ? (
                        <Image
                          source={{ uri: fullThumb }}
                          style={styles.artThumbnailImg}
                          resizeMode="cover"
                        />
                      ) : (
                        <Palette size={22} color="#8A660C" />
                      )}
                    </View>
                    <View style={styles.artInfo}>
                      <Text style={styles.artName} numberOfLines={1}>
                        {item.art_name}
                      </Text>
                      <Text style={styles.artMeta}>
                        {item.lines?.toLocaleString?.() ?? (item.lines || 3500)} Lines
                      </Text>
                      {dateDisplay && (
                        <Text style={styles.artDateText}>
                          {item.updated_at ? `Updated ${dateDisplay}` : `Created ${dateDisplay}`}
                        </Text>
                      )}
                    </View>
                    <View style={styles.statusBadge}>
                      <CheckCircle2 size={10} color="#15803D" />
                      <Text style={styles.statusBadgeText}>Ready</Text>
                    </View>
                  </View>

                  {/* Dual Action Buttons: Voice Guide & Instructions */}
                  <View style={styles.artActionsRow}>
                    <TouchableOpacity
                      style={[styles.actionPillBtn, styles.btnVoice]}
                      onPress={() => {
                        if (onOpenVoice) {
                          onOpenVoice(item);
                        } else {
                          Alert.alert('🎙️ Voice Guide', `Opening Voice Assistant for "${item.art_name}"`);
                        }
                      }}
                      activeOpacity={0.85}
                    >
                      <Mic size={14} color="#FFFFFF" />
                      <Text style={styles.btnVoiceText}>Voice Guide</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.actionPillBtn, styles.btnPdf]}
                      onPress={() => {
                        if (onOpenInstructions) {
                          onOpenInstructions(item);
                        } else {
                          Alert.alert('📄 Instructions', `Opening Instructions for "${item.art_name}"`);
                        }
                      }}
                      activeOpacity={0.85}
                    >
                      <FileText size={14} color={Colors.text} />
                      <Text style={styles.btnPdfText}>Instructions</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>

        {/* 5. BOTTOM NAVIGATION BAR */}
        <Navbar activeTab="studio" onSelectTab={onNavigateTab} />
      </View>

      {/* String Art Name Creation Popup */}
      <CreatePopup
        visible={isCreatePopupOpen}
        onClose={() => setIsCreatePopupOpen(false)}
        onArtCreated={(newArt) => {
          setIsCreatePopupOpen(false);
          if (onNavigateGeneration) {
            onNavigateGeneration(newArt);
          }
        }}
        onSessionExpired={onLogout}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeContainer: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  screenWrapper: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
  },
  scrollContainer: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    gap: 16,
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
  },

  /* Top Header */
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  brandBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.card,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    gap: 8,
  },
  brandIconCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#FEF7EA',
    justifyContent: 'center',
    alignItems: 'center',
  },
  brandName: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.text,
    letterSpacing: -0.2,
  },
  creditsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.card,
    paddingVertical: 6,
    paddingLeft: 12,
    paddingRight: 6,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: '#E5CA80',
    gap: 6,
  },
  creditsCount: {
    fontSize: 13,
    fontWeight: '700',
    color: '#7A5806',
  },
  creditsAddBadge: {
    backgroundColor: Colors.primary,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 9999,
  },
  creditsAddText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  /* Hero Card */
  heroCard: {
    backgroundColor: Colors.card,
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    gap: 14,
  },
  heroBadgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  pillTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3EFE6',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 9999,
    gap: 5,
  },
  pillTagIcon: {
    fontSize: 12,
  },
  pillTagText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#57534E',
  },
  creditCostBadge: {
    backgroundColor: '#FDF7EA',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: '#F3E4C1',
  },
  creditCostText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#936B09',
  },
  heroTextGroup: {
    gap: 4,
  },
  heroTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: Colors.text,
    letterSpacing: -0.4,
  },
  heroSubtitle: {
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 19,
  },
  heroActionBtn: {
    backgroundColor: Colors.primary,
    borderRadius: 9999,
    height: 48,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  heroActionBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },

  /* 3 Individual Stat Cards */
  statsCardsRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  individualStatCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: '#ECE6DC',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    ...Platform.select({
      ios: {
        shadowColor: '#1C1917',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 5,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  statIconBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
    borderWidth: 1,
  },
  statTotalBg: {
    backgroundColor: '#F7F5F0',
    borderColor: '#ECE5D8',
  },
  statCompletedBg: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  statPendingBg: {
    backgroundColor: '#FEF3C7',
    borderColor: '#FDE68A',
  },
  statNumber: {
    fontSize: 20,
    fontWeight: '800',
    color: '#1C1917',
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#78716C',
  },

  /* Section Header */
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#1C1917',
    letterSpacing: -0.2,
  },
  sectionSubtitle: {
    fontSize: 11,
    color: '#78716C',
    marginTop: 1,
  },
  viewAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FAF5EA',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: '#EFE1C2',
  },
  viewAllText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: Colors.primary,
  },

  /* Loading & Empty States */
  loadingBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#EFECE6',
    gap: 8,
  },
  loadingText: {
    fontSize: 12,
    color: '#78716C',
  },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#EFECE6',
    gap: 8,
  },
  emptyIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#FAF2DF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1C1917',
  },
  emptySubtitle: {
    fontSize: 12,
    color: '#78716C',
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: 12,
  },
  emptyActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingVertical: 9,
    paddingHorizontal: 18,
    borderRadius: 9999,
    marginTop: 8,
  },
  emptyActionBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  /* Art Card */
  artCard: {
    backgroundColor: Colors.card,
    borderRadius: 20,
    padding: 15,
    borderWidth: 1,
    borderColor: '#EFECE6',
    gap: 12,
    ...Platform.select({
      ios: {
        shadowColor: '#1C1917',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 5,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  artCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  artPreviewCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#F5ECCF',
    borderWidth: 1.5,
    borderColor: '#E2D3A8',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  artThumbnailImg: {
    width: '100%',
    height: '100%',
    borderRadius: 26,
  },
  artInfo: {
    flex: 1,
    gap: 2,
  },
  artName: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.text,
    letterSpacing: -0.2,
  },
  artMeta: {
    fontSize: 11.5,
    color: Colors.textSecondary,
    fontWeight: '500',
  },
  artDateText: {
    fontSize: 10.5,
    color: '#A8A29E',
    marginTop: 1,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#065F46',
  },

  /* Action Buttons Row */
  artActionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  actionPillBtn: {
    flex: 1,
    height: 38,
    borderRadius: 9999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  btnVoice: {
    backgroundColor: Colors.primary,
  },
  btnVoiceText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  btnPdf: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D8D2C6',
  },
  btnPdfText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.text,
  },
});
