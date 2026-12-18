import React, { useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Platform,
  StatusBar as RNStatusBar,
} from 'react-native';
import { useSafeAreaInsets, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import {
  User as UserIcon,
  Mail,
  Calendar,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  LogOut,
  Coins,
  Wallet,
  AlertCircle,
  RefreshCw,
} from 'lucide-react-native';
import { useProfilePage } from '@/hooks/useProfilePage';
import { useWallet } from '@/hooks/useWallet';
import { Colors, Shadows } from '@/constants/theme';
import Navbar, { NavTab } from '@/components/navbar';

interface ProfileProps {
  onNavigateTab: (tab: NavTab) => void;
  onLogout?: () => void;
}

export default function Profile({ onNavigateTab, onLogout }: ProfileProps) {
  const {
    user,
    profileLoading,
    profileError,
    profileData,
    fetchProfile,
    handleLogout,
  } = useProfilePage(onLogout);
  const { wallet, refreshWallet } = useWallet();

  // Automatically fetch fresh user profile data and live wallet balance on mount
  useEffect(() => {
    fetchProfile();
    refreshWallet();
  }, [fetchProfile, refreshWallet]);

  const onLogoutPress = () => {
    handleLogout(() => {
      if (onLogout) {
        onLogout();
      }
    });
  };

  const displayName = profileData?.name || user?.name || 'Artisan';
  const displayEmail = profileData?.email || user?.email || 'Loading email...';
  const displayRegTime = profileData?.registration_time || 'Loading date & time...';
  const displayWallet = wallet !== null ? wallet : (profileData?.wallet ?? 0);

  const insets = useSafeAreaInsets();
  const topPadding = Math.max(
    insets.top,
    Platform.OS === 'android' ? (RNStatusBar.currentHeight || 28) : 0
  ) + 10;
  const bottomPadding = (insets.bottom > 0 ? insets.bottom : 0) + 84;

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
        >
          {/* Top Header Bar */}
          <View style={styles.topHeader}>
            <View style={styles.brandBadge}>
              <View style={styles.brandIconCircle}>
                <Sparkles size={14} color={Colors.primary} />
              </View>
              <Text style={styles.brandName}>HS Creations</Text>
            </View>

            <TouchableOpacity
              style={styles.logoutPill}
              onPress={onLogoutPress}
              activeOpacity={0.8}
            >
              <LogOut size={13} color={Colors.text} />
              <Text style={styles.logoutPillText}>Logout</Text>
            </TouchableOpacity>
          </View>

          {/* Profile Hero Section (Highlighted Profile Icon & Big Name) */}
          <View style={[styles.profileHeroCard, Shadows.card]}>
            {/* Highlighting Profile Icon Ring */}
            <View style={styles.avatarGlowContainer}>
              <View style={styles.avatarHighlightRing}>
                <View style={styles.avatarCircle}>
                  <UserIcon size={44} color="#8A660C" strokeWidth={2.2} />
                </View>
              </View>
            </View>

            {/* Big Name Typography */}
            <Text style={styles.profileBigName}>{displayName}</Text>

            {/* Verified Badge */}
            <View style={styles.verifiedBadge}>
              <CheckCircle2 size={13} color="#15803D" />
              <Text style={styles.verifiedText}>Active Artisan Member</Text>
            </View>

            {/* Loading Indicator or Error if any */}
            {profileLoading && (
              <View style={styles.inlineLoading}>
                <ActivityIndicator size="small" color={Colors.primary} />
                <Text style={styles.inlineLoadingText}>Syncing profile with backend...</Text>
              </View>
            )}

            {profileError && (
              <View style={styles.errorBanner}>
                <AlertCircle size={15} color={Colors.error} />
                <Text style={styles.errorText}>{profileError}</Text>
                <TouchableOpacity onPress={fetchProfile} style={styles.retryBtn}>
                  <RefreshCw size={12} color={Colors.error} />
                  <Text style={styles.retryText}>Retry</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* Account Details Section */}
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Account Details</Text>
          </View>

          <View style={[styles.detailsCard, Shadows.card]}>
            {/* Email Row */}
            <View style={styles.detailItem}>
              <View style={styles.detailIconBox}>
                <Mail size={18} color="#78716C" />
              </View>
              <View style={styles.detailTextGroup}>
                <Text style={styles.detailLabel}>Email Address</Text>
                <Text style={styles.detailValue}>{displayEmail}</Text>
              </View>
            </View>

            <View style={styles.divider} />

            {/* Registration Date & Time Row */}
            <View style={styles.detailItem}>
              <View style={styles.detailIconBox}>
                <Calendar size={18} color="#78716C" />
              </View>
              <View style={styles.detailTextGroup}>
                <Text style={styles.detailLabel}>Registration Date & Time</Text>
                <Text style={styles.detailValue}>{displayRegTime}</Text>
              </View>
            </View>

            <View style={styles.divider} />

            {/* Wallet Credits Row (Replaced User Account ID) */}
            <View style={styles.detailItem}>
              <View style={styles.detailIconBox}>
                <Wallet size={18} color="#8A660C" />
              </View>
              <View style={styles.detailTextGroup}>
                <Text style={styles.detailLabel}>Wallet Credits</Text>
                <Text style={styles.detailValue}>
                  {displayWallet} {displayWallet === 1 ? 'Credit' : 'Credits'}
                </Text>
              </View>
            </View>
          </View>

          {/* Credits Summary Card */}


          {/* Logout Action Card */}
          <TouchableOpacity
            style={styles.logoutBtn}
            onPress={onLogoutPress}
            activeOpacity={0.85}
          >
            <LogOut size={16} color={Colors.error} />
            <Text style={styles.logoutBtnText}>Log Out of Account</Text>
          </TouchableOpacity>
        </ScrollView>

        {/* Bottom Navigation Bar */}
        <Navbar activeTab="profile" onSelectTab={onNavigateTab} />
      </View>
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
    marginBottom: 4,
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
  },
  brandIconCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#F7F3EB',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#EFE7DA',
  },
  brandName: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.text,
  },
  logoutPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.card,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: '#D8D2C6',
    gap: 6,
  },
  logoutPillText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.text,
  },

  /* Profile Hero Card */
  profileHeroCard: {
    backgroundColor: Colors.card,
    borderRadius: 24,
    paddingVertical: 28,
    paddingHorizontal: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.cardBorder,
  },
  avatarGlowContainer: {
    marginBottom: 16,
  },
  avatarHighlightRing: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: '#FAF3E3',
    borderWidth: 3,
    borderColor: Colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 6,
  },
  avatarCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#FDF7EB',
    borderWidth: 1.5,
    borderColor: '#E8CA7A',
    justifyContent: 'center',
    alignItems: 'center',
  },
  profileBigName: {
    fontSize: 26,
    fontWeight: '800',
    color: Colors.text,
    letterSpacing: -0.5,
    textAlign: 'center',
    marginBottom: 8,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#EDFDF2',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  verifiedText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#15803D',
  },
  inlineLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
  },
  inlineLoadingText: {
    fontSize: 12,
    color: Colors.textSecondary,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 14,
    backgroundColor: Colors.errorBg,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.errorBorder,
  },
  errorText: {
    fontSize: 12,
    color: Colors.error,
    flex: 1,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  retryText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.error,
  },

  /* Details Card */
  sectionHeaderRow: {
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  detailsCard: {
    backgroundColor: Colors.card,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
  },
  detailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 6,
  },
  detailIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#F7F3EC',
    borderWidth: 1,
    borderColor: '#ECE4D8',
    justifyContent: 'center',
    alignItems: 'center',
  },
  detailTextGroup: {
    flex: 1,
    gap: 2,
  },
  detailLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  detailValue: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.text,
  },
  detailValueMono: {
    fontSize: 13,
    fontWeight: '500',
    color: Colors.textSecondary,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  divider: {
    height: 1,
    backgroundColor: '#F0ECE4',
    marginVertical: 10,
  },

  /* Credits Card */
  creditsCard: {
    backgroundColor: '#FAF5EC',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E8CA7A',
    gap: 12,
  },
  creditsTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  creditsIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#F5E8C7',
    borderWidth: 1,
    borderColor: '#DFBF73',
    justifyContent: 'center',
    alignItems: 'center',
  },
  creditsTextGroup: {
    flex: 1,
  },
  creditsTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#634705',
  },
  creditsSub: {
    fontSize: 12,
    color: '#8A660C',
    marginTop: 2,
  },
  billingNavBtn: {
    backgroundColor: '#FFFFFF',
    height: 38,
    borderRadius: 9999,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#DEB964',
  },
  billingNavBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#735104',
  },

  /* Logout Button */
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FFF5F5',
    borderWidth: 1,
    borderColor: '#FED7D7',
    borderRadius: 9999,
    height: 48,
    marginTop: 4,
  },
  logoutBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.error,
  },
});
