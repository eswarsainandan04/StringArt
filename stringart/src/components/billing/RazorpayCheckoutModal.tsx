import React, { useEffect, useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Platform,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { X, ShieldCheck } from 'lucide-react-native';
import { Colors } from '@/constants/theme';

export interface RazorpayOrderPayload {
  payment_id: string;
  order_id: string;
  key_id: string;
  purchase_amount: number;
  credits: number;
  plan: string;
  userName?: string;
  userEmail?: string;
}

export interface RazorpaySuccessResult {
  payment_id: string;
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayCheckoutModalProps {
  visible: boolean;
  orderData: RazorpayOrderPayload | null;
  onSuccess: (result: RazorpaySuccessResult) => void;
  onDismiss: () => void;
  onFailure: (errorMessage: string) => void;
}

export default function RazorpayCheckoutModal({
  visible,
  orderData,
  onSuccess,
  onDismiss,
  onFailure,
}: RazorpayCheckoutModalProps) {
  // Web checkout handler (direct Razorpay checkout.js script integration for Web)
  useEffect(() => {
    if (Platform.OS !== 'web' || !visible || !orderData) return;

    let isMounted = true;

    const launchWebCheckout = () => {
      const RazorpayConstructor = (window as any).Razorpay;
      if (!RazorpayConstructor) {
        onFailure('Razorpay SDK could not be loaded.');
        return;
      }

      let isHandled = false;
      const sendSuccessWeb = (response: any) => {
        if (!isMounted || isHandled) return;
        isHandled = true;
        onSuccess({
          payment_id: orderData.payment_id,
          razorpay_order_id: response?.razorpay_order_id || orderData.order_id,
          razorpay_payment_id: response?.razorpay_payment_id || '',
          razorpay_signature: response?.razorpay_signature || '',
        });
      };

      const options = {
        key: orderData.key_id,
        amount: Math.round(orderData.purchase_amount * 100),
        currency: 'INR',
        name: 'String Art Store',
        description: `${orderData.plan.toUpperCase()} Plan (${orderData.credits} Credits)`,
        order_id: orderData.order_id,
        prefill: {
          name: orderData.userName || '',
          email: orderData.userEmail || '',
        },
        theme: {
          color: '#1C1917',
        },
        handler: (response: any) => {
          sendSuccessWeb(response);
        },
        modal: {
          ondismiss: () => {
            if (!isMounted || isHandled) return;
            onDismiss();
          },
        },
      };

      const rzpInstance = new RazorpayConstructor(options);
      rzpInstance.on('payment.success', (response: any) => {
        sendSuccessWeb(response);
      });
      rzpInstance.on('payment.failed', (response: any) => {
        if (!isMounted || isHandled) return;
        onFailure(response.error?.description || 'Payment was unsuccessful.');
      });
      rzpInstance.open();
    };

    if ((window as any).Razorpay) {
      launchWebCheckout();
    } else {
      const script = document.createElement('script');
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = launchWebCheckout;
      script.onerror = () => onFailure('Failed to load Razorpay Checkout script.');
      document.body.appendChild(script);
    }

    return () => {
      isMounted = false;
    };
  }, [visible, orderData]);

  // Mobile WebView HTML (for Android & iOS Expo)
  const checkoutHtml = useMemo(() => {
    if (!orderData) return '';

    const amountInPaise = Math.round(orderData.purchase_amount * 100);

    return `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
        <title>Razorpay Checkout</title>
        <style>
          * { box-sizing: border-box; }
          body, html {
            margin: 0;
            padding: 0;
            width: 100%;
            height: 100%;
            background-color: #FAF5EC;
            display: flex;
            align-items: center;
            justify-content: center;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          }
          .loader-container {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 14px;
            color: #573D03;
          }
          .spinner {
            width: 36px;
            height: 36px;
            border: 3.5px solid #E8CA7A;
            border-top-color: #1C1917;
            border-radius: 50%;
            animation: spin 0.8s linear infinite;
          }
          @keyframes spin {
            to { transform: rotate(360deg); }
          }
        </style>
        <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
      </head>
      <body>
        <div class="loader-container" id="loading-box">
          <div class="spinner"></div>
          <div style="font-size: 14px; font-weight: 600;">Opening Razorpay Checkout...</div>
        </div>

        <script>
          function postRN(msg) {
            if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
              window.ReactNativeWebView.postMessage(JSON.stringify(msg));
            }
          }

          var isSuccessReported = false;

          function sendSuccess(response) {
            if (isSuccessReported) return;
            isSuccessReported = true;
            postRN({
              type: "PAYMENT_SUCCESS",
              data: {
                razorpay_order_id: (response && response.razorpay_order_id) || "${orderData.order_id}",
                razorpay_payment_id: (response && response.razorpay_payment_id) || "",
                razorpay_signature: (response && response.razorpay_signature) || ""
              }
            });
          }

          var options = {
            key: "${orderData.key_id}",
            amount: ${amountInPaise},
            currency: "INR",
            name: "String Art Store",
            description: "${orderData.plan.toUpperCase()} Plan (${orderData.credits} Credits)",
            order_id: "${orderData.order_id}",
            prefill: {
              name: "${orderData.userName || ''}",
              email: "${orderData.userEmail || ''}",
              contact: ""
            },
            theme: {
              color: "#1C1917"
            },
            handler: function (response) {
              sendSuccess(response);
            },
            modal: {
              ondismiss: function () {
                if (!isSuccessReported) {
                  postRN({ type: "PAYMENT_CANCELLED" });
                }
              }
            }
          };

          try {
            var rzp = new Razorpay(options);

            // Listen directly to payment.success event to catch the green tick instant
            rzp.on("payment.success", function (resp) {
              sendSuccess(resp);
            });

            rzp.on("payment.failed", function (resp) {
              postRN({
                type: "PAYMENT_FAILED",
                error: (resp.error && resp.error.description) || "Payment failed"
              });
            });

            window.onload = function() {
              var loader = document.getElementById("loading-box");
              if (loader) loader.style.display = "none";
              rzp.open();
            };
          } catch(err) {
            postRN({
              type: "PAYMENT_FAILED",
              error: err.toString()
            });
          }
        </script>
      </body>
      </html>
    `;
  }, [orderData]);

  if (!visible || !orderData) return null;

  // On Web, Razorpay checkout overlay handles its own rendering
  if (Platform.OS === 'web') {
    return null;
  }

  const handleMessage = (event: any) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'PAYMENT_SUCCESS') {
        onSuccess({
          payment_id: orderData.payment_id,
          razorpay_order_id: data.data.razorpay_order_id,
          razorpay_payment_id: data.data.razorpay_payment_id,
          razorpay_signature: data.data.razorpay_signature,
        });
      } else if (data.type === 'PAYMENT_CANCELLED') {
        onDismiss();
      } else if (data.type === 'PAYMENT_FAILED') {
        onFailure(data.error || 'Payment failed.');
      }
    } catch (e) {
      console.warn('[RazorpayCheckoutModal] Message parse error:', e);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onDismiss}
    >
      <SafeAreaView style={styles.container}>
        {/* Header Bar */}
        <View style={styles.header}>
          <View style={styles.headerTitleRow}>
            <ShieldCheck size={18} color="#15803D" />
            <Text style={styles.headerTitle}>Razorpay Secure Checkout</Text>
          </View>
          <TouchableOpacity
            style={styles.closeBtn}
            onPress={onDismiss}
            activeOpacity={0.7}
          >
            <X size={20} color={Colors.text} />
          </TouchableOpacity>
        </View>

        {/* Amount & Plan summary subheader */}
        <View style={styles.summaryBar}>
          <Text style={styles.summaryPlan}>
            {orderData.plan.toUpperCase()} • {orderData.credits} Credits
          </Text>
          <Text style={styles.summaryAmount}>₹{orderData.purchase_amount}</Text>
        </View>

        {/* WebView with Razorpay Standard Checkout */}
        <View style={styles.webviewContainer}>
          <WebView
            originWhitelist={['*']}
            source={{ html: checkoutHtml }}
            onMessage={handleMessage}
            javaScriptEnabled={true}
            domStorageEnabled={true}
            startInLoadingState={true}
            onShouldStartLoadWithRequest={(request) => {
              const { url } = request;
              // Allow standard web navigation for Razorpay checkout, 3DS banking OTP pages, etc.
              if (
                url.startsWith('http://') ||
                url.startsWith('https://') ||
                url.startsWith('about:') ||
                url.startsWith('data:')
              ) {
                return true;
              }

              // Intercept UPI intents & external apps (upi://, intent://, phonepe://, paytmmp://, gpay://, etc.)
              Linking.openURL(url).catch((err) => {
                console.warn('[RazorpayCheckoutModal] Failed to open external payment app:', err);
              });
              return false;
            }}
            renderLoading={() => (
              <View style={styles.loadingOverlay}>
                <ActivityIndicator size="large" color={Colors.primary} />
                <Text style={styles.loadingText}>Connecting to Razorpay...</Text>
              </View>
            )}
          />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  header: {
    height: 52,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E0D8',
    backgroundColor: '#FFFFFF',
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.text,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F5F0E8',
    justifyContent: 'center',
    alignItems: 'center',
  },
  summaryBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#FAF5EC',
    borderBottomWidth: 1,
    borderBottomColor: '#E8CA7A',
  },
  summaryPlan: {
    fontSize: 13,
    fontWeight: '700',
    color: '#8A660C',
  },
  summaryAmount: {
    fontSize: 16,
    fontWeight: '800',
    color: '#573D03',
  },
  webviewContainer: {
    flex: 1,
    backgroundColor: '#FAF5EC',
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#FAF5EC',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
});
