import { useState, useEffect, useCallback } from 'react';
import { Linking, Alert, Platform } from 'react-native';
import { TokenStorage } from '@/utils/tokenstorage';
import { BACKEND_URL } from '@/utils/config';

export interface PlanOption {
  id: 'silver' | 'gold' | 'platinum';
  name: string;
  badge?: string;
  credits: number;
  price: number; // in Rupees
  popular?: boolean;
  accentColor: string;
}

export function useBillingPage() {
  const [balance, setBalance] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [purchasingPlanId, setPurchasingPlanId] = useState<string | null>(null);
  const [customCredits, setCustomCredits] = useState<string>('50');
  const [plans, setPlans] = useState<PlanOption[]>([]);
  const [rupeesPerArt, setRupeesPerArt] = useState<number>(0);

  // Razorpay Checkout Modal state
  const [activeRazorpayOrder, setActiveRazorpayOrder] = useState<{
    payment_id: string;
    order_id: string;
    key_id: string;
    purchase_amount: number;
    credits: number;
    plan: string;
    userName?: string;
    userEmail?: string;
  } | null>(null);
  const [isCheckoutVisible, setIsCheckoutVisible] = useState<boolean>(false);

  // Dynamic Rate from backend .env
  const customCreditsNum = Math.max(1, parseInt(customCredits, 10) || 0);
  const customAmount = customCreditsNum * rupeesPerArt;

  // Authenticated fetch with automatic token handling and 401 refresh
  const authenticatedFetch = async (url: string, options: RequestInit = {}): Promise<Response> => {
    let token = await TokenStorage.getAccessToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers as Record<string, string> || {}),
    };

    let res = await fetch(url, { ...options, headers });

    // Handle 401 Unauthorized via refresh token
    if (res.status === 401) {
      const refreshToken = await TokenStorage.getRefreshToken();
      if (refreshToken) {
        try {
          const refreshRes = await fetch(`${BACKEND_URL}/api/auth/refresh`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ refresh_token: refreshToken }),
          });

          if (refreshRes.ok) {
            const refreshData = await refreshRes.json();
            const newToken = refreshData.access_token;
            if (newToken) {
              await TokenStorage.saveTokens(newToken, refreshToken);
              // Retry request with new token
              const retryHeaders = {
                ...headers,
                Authorization: `Bearer ${newToken}`,
              };
              res = await fetch(url, { ...options, headers: retryHeaders });
            }
          }
        } catch (e) {
          console.warn('[useBillingPage] Token refresh failed:', e);
        }
      }
    }

    return res;
  };

  // Fetch dynamic plans & pricing from backend .env, and current user credit balance
  const fetchBalance = useCallback(async () => {
    try {
      setLoading(true);

      // 1. Fetch dynamic pricing & plans configured in backend .env
      try {
        const plansRes = await fetch(`${BACKEND_URL}/api/payments/plans`);
        if (plansRes.ok) {
          const plansData = await plansRes.json();
          if (plansData.plans && Array.isArray(plansData.plans)) {
            setPlans(plansData.plans);
          }
          if (typeof plansData.rupees_per_art === 'number') {
            setRupeesPerArt(plansData.rupees_per_art);
          }
        }
      } catch (plansErr) {
        console.warn('[useBillingPage] Plans fetch fallback:', plansErr);
      }

      // 2. Fetch user wallet balance
      const user = await TokenStorage.getUser();
      if (!user?.user_id) {
        setBalance(0);
        return;
      }

      const res = await authenticatedFetch(`${BACKEND_URL}/api/payments/balance`);
      if (res.ok) {
        const data = await res.json();
        setBalance(data.wallet ?? 0);
      } else {
        setBalance(0);
      }
    } catch (err) {
      console.warn('[useBillingPage] Balance fetch fallback:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBalance();
  }, [fetchBalance]);

  // Initiate purchase flow: creates Razorpay order via backend
  const handlePurchase = async (planKey: string, credits: number, amount: number) => {
    if (amount <= 0 || credits <= 0) {
      Alert.alert('Invalid Amount', 'Please select or enter a valid credit amount.');
      return;
    }

    try {
      setPurchasingPlanId(planKey);
      const user = await TokenStorage.getUser();

      if (!user?.user_id) {
        Alert.alert('Session Expired', 'Please log in again to complete purchases.');
        return;
      }

      // 1. Call Backend Order Launch API: POST /api/payments/launch
      const planType = planKey.toLowerCase().includes('silver')
        ? 'silver'
        : planKey.toLowerCase().includes('gold')
        ? 'gold'
        : planKey.toLowerCase().includes('platinum')
        ? 'platinum'
        : 'custom';

      const launchPayload: {
        plan: string;
        entered_credits?: number;
      } = {
        plan: planType,
      };

      if (planType === 'custom') {
        launchPayload.entered_credits = credits;
      }

      const launchRes = await authenticatedFetch(`${BACKEND_URL}/api/payments/launch`, {
        method: 'POST',
        body: JSON.stringify(launchPayload),
      });

      if (!launchRes.ok) {
        const errJson = await launchRes.json().catch(() => ({}));
        throw new Error(errJson.detail || 'Could not initiate payment order.');
      }

      const launchData = await launchRes.json();

      // 2. Open Razorpay Checkout Modal
      setActiveRazorpayOrder({
        payment_id: launchData.payment_id,
        order_id: launchData.order_id,
        key_id: launchData.key_id,
        purchase_amount: launchData.purchase_amount,
        credits: launchData.credits,
        plan: launchData.plan,
        userName: (user as any)?.name || (user as any)?.full_name || 'Customer',
        userEmail: (user as any)?.email || 'customer@stringart.com',
      });
      setIsCheckoutVisible(true);
    } catch (error: any) {
      Alert.alert('Payment Error', error?.message || 'Could not initiate payment.');
    } finally {
      setPurchasingPlanId(null);
    }
  };

  // Verify payment with backend: POST /api/payments/verify
  const verifyPaymentWithBackend = async (
    paymentId: string,
    status: 'SUCCESS' | 'FAILURE' | 'CHECK',
    razorpayOrderId?: string,
    razorpayPaymentId?: string,
    razorpaySignature?: string
  ) => {
    try {
      setLoading(true);
      const verifyRes = await authenticatedFetch(`${BACKEND_URL}/api/payments/verify`, {
        method: 'POST',
        body: JSON.stringify({
          payment_id: paymentId,
          status: status,
          razorpay_order_id: razorpayOrderId,
          razorpay_payment_id: razorpayPaymentId,
          razorpay_signature: razorpaySignature,
          transaction_ref: razorpayPaymentId || `RZP_${Date.now()}`,
        }),
      });

      const verifyData = await verifyRes.json();

      if (verifyRes.ok && verifyData.status === 'success') {
        setBalance(verifyData.wallet ?? 0);
        Alert.alert(
          '🎉 Payment Successful!',
          `Successfully added ${verifyData.credits_added} credits.\nYour new balance is ${verifyData.wallet} credits!`
        );
      } else if (status === 'SUCCESS') {
        Alert.alert('Verification Notice', verifyData.message || 'Payment is being processed.');
        fetchBalance();
      } else {
        // Silently refresh balance after check/dismiss
        fetchBalance();
      }
    } catch (err: any) {
      console.error('[useBillingPage] Verification error:', err);
      fetchBalance();
    } finally {
      setLoading(false);
    }
  };

  // Razorpay Callbacks
  const handleRazorpaySuccess = async (result: {
    payment_id: string;
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  }) => {
    setIsCheckoutVisible(false);
    setActiveRazorpayOrder(null);
    await verifyPaymentWithBackend(
      result.payment_id,
      'SUCCESS',
      result.razorpay_order_id,
      result.razorpay_payment_id,
      result.razorpay_signature
    );
  };

  const handleRazorpayDismiss = async () => {
    if (activeRazorpayOrder) {
      const pid = activeRazorpayOrder.payment_id;
      const orderId = activeRazorpayOrder.order_id;
      setIsCheckoutVisible(false);
      setActiveRazorpayOrder(null);
      // Query backend to verify if order was actually paid before dismissing (handles case where user closed after green tick)
      await verifyPaymentWithBackend(pid, 'CHECK', orderId);
    } else {
      setIsCheckoutVisible(false);
    }
  };

  const handleRazorpayFailure = async (errorMsg: string) => {
    if (activeRazorpayOrder) {
      const pid = activeRazorpayOrder.payment_id;
      const orderId = activeRazorpayOrder.order_id;
      setIsCheckoutVisible(false);
      setActiveRazorpayOrder(null);
      // Also query backend to guarantee no false failure if money was deducted
      await verifyPaymentWithBackend(pid, 'CHECK', orderId);
    } else {
      setIsCheckoutVisible(false);
    }
    Alert.alert('Payment Notice', errorMsg || 'Transaction was not completed.');
  };

  // Adjust custom credits by step
  const adjustCustomCredits = (delta: number) => {
    const current = parseInt(customCredits, 10) || 0;
    const nextVal = Math.max(10, current + delta);
    setCustomCredits(String(nextVal));
  };

  return {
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
    // Razorpay modal integration
    activeRazorpayOrder,
    isCheckoutVisible,
    handleRazorpaySuccess,
    handleRazorpayDismiss,
    handleRazorpayFailure,
  };
}
