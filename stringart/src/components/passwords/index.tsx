import React, { useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import {
  Sparkles,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
  Clock,
  RotateCcw,
  ShieldCheck,
  Mail,
} from 'lucide-react-native';
import { useOTPVerification } from '@/hooks/useOTPVerification';
import { Colors, Shadows } from '@/constants/theme';

export interface PasswordOTPProps {
  page: 'verification' | 'reset';
  email: string;
  name?: string;
  password?: string;
  initialOtp?: string | null;
  initialExpiresAt?: number | null;
  onSuccess?: (data?: any) => void;
  onNavigateBack?: () => void;
}

export default function PasswordOTP({
  page,
  email,
  name,
  password,
  initialOtp,
  initialExpiresAt,
  onSuccess,
  onNavigateBack,
}: PasswordOTPProps) {
  const inputRef = useRef<any>(null);

  const {
    otp,
    setOtp,
    secondsLeft,
    formatTime,
    isExpired,
    resendCooldown,
    loading,
    resending,
    error,
    success,
    sendOtp,
    verifyAndProceed,
    newPassword,
    setNewPassword,
    confirmPassword,
    setConfirmPassword,
    showPassword,
    toggleShowPassword,
  } = useOTPVerification({
    email,
    page,
    name,
    password,
    initialOtp,
    initialExpiresAt,
  });

  const isVerification = page === 'verification';
  const title = isVerification ? 'Verify Your Email' : 'Reset Password';
  const subtitle = isVerification
    ? 'Enter the 6-digit code sent to your email to activate your account.'
    : 'Enter the 6-digit code sent to your email and set a new password.';

  const handlePressOtpBox = () => {
    inputRef.current?.focus();
  };

  const handleOtpChange = (text: string) => {
    // Only allow digits and max 6
    const cleaned = text.replace(/[^0-9]/g, '').slice(0, 6);
    setOtp(cleaned);
  };

  const onSubmit = () => {
    verifyAndProceed({
      onSuccess: (data) => {
        if (onSuccess) {
          onSuccess(data);
        }
      },
    });
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.container}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Top Bar Navigation / Brand Header */}
        <View style={styles.topBar}>
          <View style={styles.brandBadge}>
            <View style={styles.brandIconCircle}>
              <Sparkles size={14} color={Colors.primary} />
            </View>
            <Text style={styles.brandText}>HS Creations</Text>
          </View>
          <View style={styles.pillTag}>
            <Text style={styles.pillTagText}>
              {isVerification ? 'Verification' : 'Security Reset'}
            </Text>
          </View>
        </View>

        {/* Main Card */}
        <View style={[styles.card, Shadows.card]}>
          {/* Card Header */}
          <View style={styles.cardHeader}>
            <View style={styles.shieldBadge}>
              <ShieldCheck size={28} color={Colors.primary} />
            </View>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.subtitle}>{subtitle}</Text>
            <View style={styles.emailPill}>
              <Mail size={13} color={Colors.textSecondary} />
              <Text style={styles.emailText} numberOfLines={1}>
                {email}
              </Text>
            </View>
          </View>

          {/* Feedback Banners */}
          {error ? (
            <View style={styles.errorBox}>
              <AlertCircle size={16} color={Colors.error} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          {success ? (
            <View style={styles.successBox}>
              <CheckCircle2 size={16} color={Colors.success} />
              <Text style={styles.successText}>{success}</Text>
            </View>
          ) : null}

          {/* OTP Section */}
          <View style={styles.form}>
            <View style={styles.inputGroup}>
              <View style={styles.otpHeaderRow}>
                <Text style={styles.label}>Enter 6-Digit Code</Text>
                <View style={styles.timerRow}>
                  <Clock size={13} color={isExpired ? Colors.error : Colors.textSecondary} />
                  <Text
                    style={[
                      styles.timerText,
                      isExpired && { color: Colors.error, fontWeight: '700' },
                    ]}
                  >
                    {isExpired ? 'Expired' : formatTime(secondsLeft)}
                  </Text>
                </View>
              </View>

              {/* 6-Digit Visual Boxes */}
              <TouchableOpacity
                activeOpacity={1}
                onPress={handlePressOtpBox}
                style={styles.otpBoxesRow}
              >
                {[0, 1, 2, 3, 4, 5].map((index) => {
                  const digit = otp[index] || '';
                  const isCurrent = otp.length === index;
                  return (
                    <View
                      key={index}
                      style={[
                        styles.otpBox,
                        isCurrent && styles.otpBoxActive,
                        digit ? styles.otpBoxFilled : null,
                        isExpired && styles.otpBoxExpired,
                      ]}
                    >
                      <Text
                        style={[
                          styles.otpDigit,
                          digit ? styles.otpDigitFilled : null,
                        ]}
                      >
                        {digit}
                      </Text>
                    </View>
                  );
                })}
              </TouchableOpacity>

              {/* Hidden Actual Input */}
              <TextInput
                ref={inputRef}
                style={styles.hiddenInput}
                value={otp}
                onChangeText={handleOtpChange}
                keyboardType="number-pad"
                maxLength={6}
                autoFocus
                autoCorrect={false}
              />
            </View>

            {/* Resend OTP Bar */}
            <View style={styles.resendRow}>
              <Text style={styles.resendPrompt}>Didn&apos;t receive code?</Text>
              {resending ? (
                <View style={styles.resendingRow}>
                  <ActivityIndicator size="small" color={Colors.primary} />
                  <Text style={styles.resendingText}>Sending...</Text>
                </View>
              ) : resendCooldown > 0 ? (
                <Text style={styles.cooldownText}>
                  Resend in {resendCooldown}s
                </Text>
              ) : (
                <TouchableOpacity
                  onPress={() => sendOtp()}
                  style={styles.resendButton}
                  activeOpacity={0.7}
                >
                  <RotateCcw size={13} color={Colors.primary} />
                  <Text style={styles.resendButtonText}>Resend Code</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Password Reset Fields (Only when page === 'reset') */}
            {!isVerification && (
              <View style={styles.resetFieldsGroup}>
                {/* New Password */}
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>New Password</Text>
                  <View style={styles.inputWrapper}>
                    <Lock size={16} color={Colors.textTertiary} style={styles.inputIcon} />
                    <TextInput
                      style={styles.input}
                      placeholder="Minimum 6 characters"
                      placeholderTextColor={Colors.textTertiary}
                      value={newPassword}
                      onChangeText={setNewPassword}
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                    <TouchableOpacity
                      onPress={toggleShowPassword}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      style={styles.eyeButton}
                    >
                      {showPassword ? (
                        <EyeOff size={16} color={Colors.textSecondary} />
                      ) : (
                        <Eye size={16} color={Colors.textSecondary} />
                      )}
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Confirm New Password */}
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Confirm New Password</Text>
                  <View style={styles.inputWrapper}>
                    <Lock size={16} color={Colors.textTertiary} style={styles.inputIcon} />
                    <TextInput
                      style={styles.input}
                      placeholder="Re-enter new password"
                      placeholderTextColor={Colors.textTertiary}
                      value={confirmPassword}
                      onChangeText={setConfirmPassword}
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                    />
                  </View>
                </View>
              </View>
            )}

            {/* Primary Action Button */}
            <TouchableOpacity
              style={[styles.primaryButton, (loading || isExpired) && styles.buttonDisabled]}
              onPress={onSubmit}
              disabled={loading}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <View style={styles.buttonContentRow}>
                  <Text style={styles.primaryButtonText}>
                    {isVerification ? 'Verify & Create Account' : 'Verify & Reset Password'}
                  </Text>
                  <ArrowRight size={16} color={Colors.primaryText} />
                </View>
              )}
            </TouchableOpacity>

            {/* Back Navigation Button */}
            {onNavigateBack && (
              <TouchableOpacity
                style={styles.secondaryButton}
                onPress={onNavigateBack}
                activeOpacity={0.7}
              >
                <ArrowLeft size={14} color={Colors.text} style={{ marginRight: 6 }} />
                <Text style={styles.secondaryButtonText}>
                  {isVerification ? 'Back to Sign Up' : 'Back to Sign In'}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Footer info */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>
            HS Creations • Algorithmic String Art & CNC Automation
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 32,
  },
  topBar: {
    width: '100%',
    maxWidth: 440,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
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
  brandText: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.text,
    letterSpacing: -0.3,
  },
  pillTag: {
    backgroundColor: Colors.tagBg,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: Colors.tagBorder,
  },
  pillTagText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.tagText,
  },
  card: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: Colors.card,
    borderRadius: 24,
    padding: 32,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
  },
  cardHeader: {
    alignItems: 'center',
    marginBottom: 24,
  },
  shieldBadge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#FFFBEB',
    borderWidth: 1.5,
    borderColor: '#FDE68A',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: Colors.text,
    letterSpacing: -0.5,
    marginBottom: 6,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 19,
    textAlign: 'center',
    marginBottom: 10,
  },
  emailPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F7F3EB',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 9999,
    gap: 6,
    borderWidth: 1,
    borderColor: '#ECE4D8',
    marginTop: 4,
  },
  emailText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.text,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.errorBg,
    borderWidth: 1,
    borderColor: Colors.errorBorder,
    padding: 12,
    borderRadius: 12,
    marginBottom: 16,
    gap: 8,
  },
  errorText: {
    fontSize: 13,
    color: Colors.error,
    fontWeight: '500',
    flex: 1,
  },
  successBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.successBg,
    borderWidth: 1,
    borderColor: Colors.successBorder,
    padding: 12,
    borderRadius: 12,
    marginBottom: 16,
    gap: 8,
  },
  successText: {
    fontSize: 13,
    color: Colors.success,
    fontWeight: '500',
    flex: 1,
  },
  form: {
    gap: 16,
  },
  inputGroup: {
    gap: 8,
  },
  otpHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 2,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.text,
  },
  timerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  timerText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  otpBoxesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
  },
  otpBox: {
    flex: 1,
    aspectRatio: 1,
    maxHeight: 52,
    backgroundColor: Colors.inputBg,
    borderWidth: 1.5,
    borderColor: Colors.inputBorder,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  otpBoxActive: {
    borderColor: Colors.primary,
    backgroundColor: '#FFFDF9',
  },
  otpBoxFilled: {
    borderColor: Colors.text,
    backgroundColor: '#FFFFFF',
  },
  otpBoxExpired: {
    borderColor: Colors.errorBorder,
    backgroundColor: Colors.errorBg,
  },
  otpDigit: {
    fontSize: 22,
    fontWeight: '700',
    color: Colors.textSecondary,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  otpDigitFilled: {
    color: Colors.text,
  },
  hiddenInput: {
    position: 'absolute',
    opacity: 0,
    width: 1,
    height: 1,
  },
  resendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginVertical: 4,
  },
  resendPrompt: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  resendingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  resendingText: {
    fontSize: 13,
    color: Colors.primary,
    fontWeight: '600',
  },
  cooldownText: {
    fontSize: 13,
    color: Colors.textTertiary,
    fontWeight: '600',
  },
  resendButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  resendButtonText: {
    fontSize: 13,
    color: Colors.primary,
    fontWeight: '700',
  },
  resetFieldsGroup: {
    gap: 14,
    marginTop: 4,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.inputBg,
    borderWidth: 1,
    borderColor: Colors.inputBorder,
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 48,
  },
  inputIcon: {
    marginRight: 8,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: Colors.text,
    height: '100%',
  },
  eyeButton: {
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  primaryButton: {
    backgroundColor: Colors.primary,
    height: 50,
    borderRadius: 9999,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  buttonContentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  primaryButtonText: {
    color: Colors.primaryText,
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  secondaryButton: {
    flexDirection: 'row',
    backgroundColor: Colors.card,
    height: 46,
    borderRadius: 9999,
    borderWidth: 1.5,
    borderColor: Colors.cardBorder,
    justifyContent: 'center',
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: '600',
  },
  footer: {
    marginTop: 24,
    alignItems: 'center',
  },
  footerText: {
    fontSize: 12,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
});
