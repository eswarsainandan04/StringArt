import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TextInput,
  ActivityIndicator,
  Platform,
  StatusBar as RNStatusBar,
} from 'react-native';
import { useSafeAreaInsets, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import {
  Wallet,
  Coins,
  Sparkles,
  Zap,
  CheckCircle2,
  ShieldCheck,
  Plus,
  Minus,
  RefreshCw,
  ArrowRight,
} from 'lucide-react-native';
import { Colors, Shadows } from '@/constants/theme';
import Navbar, { NavTab } from '@/components/navbar';
import { useBillingPage, PlanOption } from '@/hooks/useBillingPage';
import RazorpayCheckoutModal from './RazorpayCheckoutModal';

interface BillingProps {
  onNavigateTab: (tab: NavTab) => void;
}

export default function Billing({ onNavigateTab }: BillingProps) {
  const {
    balance,
    loading,
    purchasingPlanId,
    plans,
    rupeesPerArt,
    customCredits,
    setCustomCredits,
    customCreditsNum,
    customAmount,
    adjustCustomCredits,
    handlePurchase,
    fetchBalance,
    activeRazorpayOrder,
    isCheckoutVisible,
    handleRazorpaySuccess,
    handleRazorpayDismiss,
    handleRazorpayFailure,
  } = useBillingPage();

  const insets = useSafeAreaInsets();
  const topPadding = Math.max(
    insets.top,
    Platform.OS === 'android' ? (RNStatusBar.currentHeight || 28) : 0
  ) + 10;
  const bottomPadding = (insets.bottom > 0 ? insets.bottom : 0) + 88;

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
          {/* Top Brand Header */}
          <View style={styles.topHeader}>
            <View style={styles.brandBadge}>
              <View style={styles.brandIconCircle}>
                <Sparkles size={14} color={Colors.primary} />
              </View>
              <Text style={styles.brandName}>HS Creations</Text>
            </View>

            <TouchableOpacity
              style={styles.refreshPill}
              onPress={fetchBalance}
              activeOpacity={0.8}
            >
              <RefreshCw size={12} color={Colors.textSecondary} />
              <Text style={styles.refreshPillText}>Sync</Text>
            </TouchableOpacity>
          </View>

          {/* Page Title */}
          <View style={styles.titleSection}>
            <Text style={styles.pageTitle}>Billing & Store</Text>
            <Text style={styles.pageSubtitle}>Top up credits securely via Razorpay (UPI, Cards & NetBanking)</Text>
          </View>

          {/* 1. HERO WALLET DATA CARD [ Wallet Icon with Number Credits <Coin Icon> ] */}
          <View style={[styles.walletDataCard, Shadows.card]}>
            <View style={styles.walletLeftCol}>
              <View style={styles.walletIconCircle}>
                <Wallet size={24} color="#8A660C" strokeWidth={2.2} />
              </View>
              <View style={styles.walletTextCol}>
                <Text style={styles.walletLabel}>Available Credits</Text>
                <View style={styles.creditsRow}>
                  {loading ? (
                    <ActivityIndicator size="small" color={Colors.primary} />
                  ) : (
                    <>
                      <Text style={styles.creditsNumber}>{balance}</Text>
                      <View style={styles.coinIconBadge}>
                        <Coins size={16} color="#8A660C" />
                      </View>
                    </>
                  )}
                </View>
              </View>
            </View>
          </View>

          {/* Section Heading: Purchase Plans */}
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>Purchase Plans</Text>
            <Text style={styles.sectionSub}>Zero fees • Instant credit</Text>
          </View>

          {/* 2. PREDEFINED PLAN CARDS */}
          <View style={styles.plansContainer}>
            {loading && plans.length === 0 ? (
              <View style={{ paddingVertical: 40, alignItems: 'center' }}>
                <ActivityIndicator size="small" color={Colors.primary} />
              </View>
            ) : (
              plans.map((plan: PlanOption) => {
                const isBuying = purchasingPlanId === plan.name;
                const isPopular = plan.popular;

              return (
                <View
                  key={plan.id}
                  style={[
                    styles.planCard,
                    isPopular && styles.popularPlanCard,
                    Shadows.card,
                  ]}
                >
                  {isPopular && (
                    <View style={styles.popularRibbon}>
                      <Zap size={10} color="#FFFFFF" fill="#FFFFFF" />
                      <Text style={styles.popularRibbonText}>MOST POPULAR</Text>
                    </View>
                  )}

                  <View style={styles.planHeaderRow}>
                    <View>
                      <View style={[styles.planBadge, { backgroundColor: `${plan.accentColor}18` }]}>
                        <Text style={[styles.planBadgeText, { color: plan.accentColor === '#E0AA32' ? '#8A660C' : plan.accentColor }]}>
                          {plan.badge || plan.name.toUpperCase()}
                        </Text>
                      </View>
                      <Text style={styles.planCardTitle}>{plan.name}</Text>
                    </View>

                    <View style={styles.planPriceGroup}>
                      <Text style={styles.planPriceText}>₹{plan.price}</Text>
                      <Text style={styles.planRateText}>₹{rupeesPerArt || 1} / credit</Text>
                    </View>
                  </View>

                  <View style={styles.planFeatureRow}>
                    <View style={styles.featureItem}>
                      <CheckCircle2 size={14} color="#16A34A" />
                      <Text style={styles.featureText}>{plan.credits} Algorithmic String Arts</Text>
                    </View>
                    <View style={styles.featureItem}>
                      <CheckCircle2 size={14} color="#16A34A" />
                      <Text style={styles.featureText}>Instructions & Voice assistant included</Text>
                    </View>
                  </View>

                  {/* Buy Now Button */}
                  <TouchableOpacity
                    style={[
                      styles.buyBtn,
                      isPopular ? styles.buyBtnPrimary : styles.buyBtnSecondary,
                      Shadows.button,
                    ]}
                    onPress={() => handlePurchase(plan.name, plan.credits, plan.price)}
                    disabled={isBuying}
                    activeOpacity={0.85}
                  >
                    {isBuying ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <View style={styles.buyBtnContent}>
                        <Text
                          style={[
                            styles.buyBtnText,
                            isPopular ? styles.buyBtnTextPrimary : styles.buyBtnTextSecondary,
                          ]}
                        >
                          Buy Now
                        </Text>
                        <ArrowRight
                          size={14}
                          color={isPopular ? '#FFFFFF' : Colors.text}
                        />
                      </View>
                    )}
                  </TouchableOpacity>
                </View>
              );
            }))}

            {/* 3. DYNAMIC CUSTOM CREDITS CARD */}
            <View style={[styles.customCard, Shadows.card]}>
              <View style={styles.customHeaderRow}>
                <View>
                  <View style={styles.customBadge}>
                    <Sparkles size={11} color="#8A660C" />
                    <Text style={styles.customBadgeText}>FLEXIBLE</Text>
                  </View>
                  <Text style={styles.customCardTitle}>Custom Credits</Text>
                  <Text style={styles.customCardSubtitle}>Enter any number of credits</Text>
                </View>

                <View style={styles.customPriceBox}>
                  <Text style={styles.customPriceLabel}>Total Cost</Text>
                  <Text style={styles.customPriceValue}>₹{customAmount}</Text>
                </View>
              </View>

              {/* Dynamic Stepper & Input Box */}
              <View style={styles.stepperContainer}>
                <TouchableOpacity
                  style={styles.stepBtn}
                  onPress={() => adjustCustomCredits(-10)}
                  activeOpacity={0.7}
                >
                  <Minus size={16} color={Colors.text} />
                </TouchableOpacity>

                <View style={styles.inputWrap}>
                  <TextInput
                    style={styles.customInput}
                    value={customCredits}
                    onChangeText={(val) => setCustomCredits(val.replace(/[^0-9]/g, ''))}
                    keyboardType="number-pad"
                    maxLength={5}
                    placeholder="50"
                    placeholderTextColor={Colors.textTertiary}
                  />
                  <Text style={styles.inputUnit}>credits</Text>
                </View>

                <TouchableOpacity
                  style={styles.stepBtn}
                  onPress={() => adjustCustomCredits(10)}
                  activeOpacity={0.7}
                >
                  <Plus size={16} color={Colors.text} />
                </TouchableOpacity>
              </View>

              {/* Get Now Button */}
              <TouchableOpacity
                style={[styles.getNowBtn, Shadows.button]}
                onPress={() => handlePurchase('Custom Plan', customCreditsNum, customAmount)}
                disabled={purchasingPlanId === 'Custom Plan'}
                activeOpacity={0.85}
              >
                {purchasingPlanId === 'Custom Plan' ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <View style={styles.buyBtnContent}>
                    <Text style={styles.getNowBtnText}>
                      Get Now • ₹{customAmount}
                    </Text>
                    <ArrowRight size={14} color="#FFFFFF" />
                  </View>
                )}
              </TouchableOpacity>
            </View>
          </View>

          {/* Trust Banner */}
          <View style={styles.trustBanner}>
            <ShieldCheck size={18} color="#15803D" />
            <Text style={styles.trustText}>
              Secured by Razorpay. Supports UPI (Google Pay, PhonePe, Paytm), Cards & NetBanking.
            </Text>
          </View>
        </ScrollView>

        {/* Bottom Navigation Bar */}
        <Navbar activeTab="billing" onSelectTab={onNavigateTab} />

        {/* Razorpay Standard Checkout Modal */}
        <RazorpayCheckoutModal
          visible={isCheckoutVisible}
          orderData={activeRazorpayOrder}
          onSuccess={handleRazorpaySuccess}
          onDismiss={handleRazorpayDismiss}
          onFailure={handleRazorpayFailure}
        />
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
  refreshPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.card,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: '#D8D2C6',
    gap: 5,
  },
  refreshPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },

  /* Title Section */
  titleSection: {
    marginTop: 4,
    marginBottom: 2,
  },
  pageTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: Colors.text,
    letterSpacing: -0.5,
  },
  pageSubtitle: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 3,
  },

  /* 1. Wallet Data Card */
  walletDataCard: {
    backgroundColor: '#FAF5EC',
    borderRadius: 22,
    paddingVertical: 18,
    paddingHorizontal: 18,
    borderWidth: 1.5,
    borderColor: '#E8CA7A',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  walletLeftCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  walletIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#F5E8C7',
    borderWidth: 1.5,
    borderColor: '#DFBF73',
    justifyContent: 'center',
    alignItems: 'center',
  },
  walletTextCol: {
    gap: 2,
  },
  walletLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#8A660C',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  creditsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  creditsNumber: {
    fontSize: 28,
    fontWeight: '800',
    color: '#573D03',
    letterSpacing: -0.5,
  },
  coinIconBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#FDF7EB',
    borderWidth: 1,
    borderColor: '#E8CA7A',
    justifyContent: 'center',
    alignItems: 'center',
  },
  walletRightBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: '#E6D7B7',
  },
  greenDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#16A34A',
  },
  walletBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#735005',
  },

  /* Section Header */
  sectionHeaderRow: {
    marginTop: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.text,
    letterSpacing: -0.2,
  },
  sectionSub: {
    fontSize: 12,
    fontWeight: '500',
    color: Colors.textSecondary,
  },

  /* Plans Container */
  plansContainer: {
    gap: 14,
  },

  /* Plan Card */
  planCard: {
    backgroundColor: Colors.card,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    position: 'relative',
    gap: 14,
  },
  popularPlanCard: {
    borderColor: Colors.primary,
    borderWidth: 2,
    backgroundColor: '#FCFAF6',
  },
  popularRibbon: {
    position: 'absolute',
    top: -11,
    right: 18,
    backgroundColor: Colors.primary,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 9999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 3,
  },
  popularRibbonText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  planHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  planBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    alignSelf: 'flex-start',
    marginBottom: 6,
  },
  planBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  planCardTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.text,
  },
  planPriceGroup: {
    alignItems: 'flex-end',
  },
  planPriceText: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.text,
    letterSpacing: -0.3,
  },
  planRateText: {
    fontSize: 11,
    fontWeight: '500',
    color: Colors.textSecondary,
  },
  planFeatureRow: {
    gap: 6,
    paddingTop: 2,
  },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  featureText: {
    fontSize: 13,
    color: Colors.textSecondary,
    fontWeight: '500',
  },

  /* Buttons */
  buyBtn: {
    height: 44,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  buyBtnPrimary: {
    backgroundColor: Colors.primary,
  },
  buyBtnSecondary: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#1C1917',
  },
  buyBtnContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  buyBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  buyBtnTextPrimary: {
    color: '#FFFFFF',
  },
  buyBtnTextSecondary: {
    color: Colors.text,
  },

  /* Custom Card */
  customCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1.5,
    borderColor: '#DFD8CC',
    gap: 14,
  },
  customHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  customBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F5ECCF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    alignSelf: 'flex-start',
    marginBottom: 6,
  },
  customBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#735005',
    letterSpacing: 0.5,
  },
  customCardTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.text,
  },
  customCardSubtitle: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  customPriceBox: {
    alignItems: 'flex-end',
    backgroundColor: '#FAF7F2',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#EFEAE1',
  },
  customPriceLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: Colors.textSecondary,
    textTransform: 'uppercase',
  },
  customPriceValue: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.text,
  },

  /* Stepper */
  stepperContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#F5F0E8',
    borderWidth: 1,
    borderColor: '#E5DFD4',
    justifyContent: 'center',
    alignItems: 'center',
  },
  inputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 44,
    backgroundColor: '#FAF7F2',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E0D8CC',
    paddingHorizontal: 12,
  },
  customInput: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.text,
    textAlign: 'center',
    minWidth: 50,
    paddingVertical: 0,
  },
  inputUnit: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginLeft: 4,
  },
  getNowBtn: {
    height: 44,
    borderRadius: 12,
    backgroundColor: '#1C1917', // Elegant Charcoal Black
    justifyContent: 'center',
    alignItems: 'center',
  },
  getNowBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  /* Trust Banner */
  trustBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginTop: 4,
  },
  trustText: {
    fontSize: 12,
    fontWeight: '500',
    color: '#15803D',
    flex: 1,
  },
});
