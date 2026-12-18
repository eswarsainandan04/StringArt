import { useState, useEffect, useCallback, useRef } from 'react';
import { BACKEND_URL } from '@/utils/config';
import { TokenStorage } from '@/utils/tokenstorage';

export interface UseOTPVerificationProps {
  email: string;
  page: 'verification' | 'reset';
  name?: string;
  password?: string;
  initialOtp?: string | null;
  initialExpiresAt?: number | null;
}

export function useOTPVerification({
  email,
  page,
  name = '',
  password = '',
  initialOtp = null,
  initialExpiresAt = null,
}: UseOTPVerificationProps) {
  const [otp, setOtp] = useState<string>('');
  const [expectedOtp, setExpectedOtp] = useState<string | null>(initialOtp);
  const [expiresAt, setExpiresAt] = useState<number>(
    initialExpiresAt || Date.now() + 5 * 60 * 1000
  );
  const [secondsLeft, setSecondsLeft] = useState<number>(300); // 5 minutes
  const [resendCooldown, setResendCooldown] = useState<number>(60);
  const [loading, setLoading] = useState<boolean>(false);
  const [resending, setResending] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccessMessage] = useState<string | null>(null);

  // Additional fields for 'reset' flow if password needs to be set on OTP screen
  const [newPassword, setNewPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const cooldownRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // 1. Tick countdown timer for 5-minute expiration
  useEffect(() => {
    timerRef.current = setInterval(() => {
      const remaining = Math.max(0, Math.floor((expiresAt - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining <= 0 && timerRef.current) {
        clearInterval(timerRef.current);
      }
    }, 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [expiresAt]);

  // 2. Tick 60-second cooldown timer for Resend button
  useEffect(() => {
    if (resendCooldown <= 0) return;
    cooldownRef.current = setInterval(() => {
      setResendCooldown((prev) => {
        if (prev <= 1) {
          if (cooldownRef.current) clearInterval(cooldownRef.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (cooldownRef.current) clearInterval(cooldownRef.current);
    };
  }, [resendCooldown]);

  // Format seconds into MM:SS
  const formatTime = (totalSeconds: number): string => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Send or Resend OTP API Call: POST /api/passwords/otp
  const sendOtp = useCallback(
    async (targetEmail = email) => {
      setError(null);
      setSuccessMessage(null);
      setResending(true);

      try {
        const response = await fetch(`${BACKEND_URL}/api/passwords/otp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: targetEmail.trim().toLowerCase(),
            page: page,
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          const detailMsg =
            typeof data?.detail === 'string'
              ? data.detail
              : data?.detail?.[0]?.msg || 'Failed to send OTP code. Please try again.';
          setError(detailMsg);
          return false;
        }

        // Store OTP in device memory with 5-minute expiration
        setExpectedOtp(data.otp);
        const newExpiry = Date.now() + (data.expires_in_seconds || 300) * 1000;
        setExpiresAt(newExpiry);
        setSecondsLeft(300);
        setResendCooldown(60);
        setOtp('');
        setSuccessMessage(`A new 6-digit code has been sent to ${targetEmail}`);
        return true;
      } catch (err: any) {
        setError(err.message || 'Unable to connect to the backend server.');
        return false;
      } finally {
        setResending(false);
      }
    },
    [email, page]
  );

  // If initialOtp wasn't provided, trigger sendOtp on mount
  useEffect(() => {
    if (!initialOtp && email) {
      sendOtp();
    }
  }, []);

  // Verify OTP & Proceed with respective flow
  const verifyAndProceed = useCallback(
    async (callbacks?: {
      onSuccess?: (resultData?: any) => void;
      onError?: (errorMsg: string) => void;
    }) => {
      setError(null);
      setSuccessMessage(null);

      const trimmedOtp = otp.trim();

      // Check OTP format
      if (!trimmedOtp || trimmedOtp.length !== 6) {
        const msg = 'Please enter the full 6-digit verification code.';
        setError(msg);
        if (callbacks?.onError) callbacks.onError(msg);
        return;
      }

      // Check Expiration (5 min)
      if (Date.now() > expiresAt || secondsLeft <= 0) {
        const msg = 'The OTP code has expired. Please tap "Resend Code" to receive a new one.';
        setError(msg);
        if (callbacks?.onError) callbacks.onError(msg);
        return;
      }

      // Match OTP in device memory
      if (!expectedOtp || trimmedOtp !== expectedOtp.trim()) {
        const msg = 'Invalid OTP code. Please check your email and enter the correct code.';
        setError(msg);
        if (callbacks?.onError) callbacks.onError(msg);
        return;
      }

      // ========================================================
      // FLOW 1: SIGNUP VERIFICATION -> POST /api/passwords/verify
      // ========================================================
      if (page === 'verification') {
        setLoading(true);
        try {
          const res = await fetch(`${BACKEND_URL}/api/passwords/verify`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: name.trim(),
              email: email.trim().toLowerCase(),
              password: password,
            }),
          });

          const data = await res.json();

          if (!res.ok) {
            const detailMsg =
              typeof data?.detail === 'string'
                ? data.detail
                : data?.detail?.[0]?.msg || 'Account creation failed.';
            setError(detailMsg);
            if (callbacks?.onError) callbacks.onError(detailMsg);
            return;
          }

          // Auto-save auth tokens and user profile
          if (data.access_token && data.user) {
            await TokenStorage.saveAuth({
              access_token: data.access_token,
              refresh_token: data.refresh_token,
              user: data.user,
            });
          }

          setSuccessMessage('Account verified successfully!');
          if (callbacks?.onSuccess) callbacks.onSuccess(data);
        } catch (err: any) {
          const msg = err.message || 'Connection error. Please try again.';
          setError(msg);
          if (callbacks?.onError) callbacks.onError(msg);
        } finally {
          setLoading(false);
        }
        return;
      }

      // ========================================================
      // FLOW 2: FORGOT PASSWORD RESET -> POST /api/passwords/reset
      // ========================================================
      if (page === 'reset') {
        // Validate new password
        if (!newPassword || newPassword.length < 6) {
          const msg = 'New password must be at least 6 characters.';
          setError(msg);
          if (callbacks?.onError) callbacks.onError(msg);
          return;
        }

        if (newPassword !== confirmPassword) {
          const msg = 'Passwords do not match. Please re-enter.';
          setError(msg);
          if (callbacks?.onError) callbacks.onError(msg);
          return;
        }

        setLoading(true);
        try {
          const res = await fetch(`${BACKEND_URL}/api/passwords/reset`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: email.trim().toLowerCase(),
              new_password: newPassword,
            }),
          });

          const data = await res.json();

          if (!res.ok) {
            const detailMsg =
              typeof data?.detail === 'string'
                ? data.detail
                : data?.detail?.[0]?.msg || 'Failed to reset password.';
            setError(detailMsg);
            if (callbacks?.onError) callbacks.onError(detailMsg);
            return;
          }

          setSuccessMessage('Password reset successfully! You can now log in.');
          if (callbacks?.onSuccess) callbacks.onSuccess(data);
        } catch (err: any) {
          const msg = err.message || 'Connection error. Please try again.';
          setError(msg);
          if (callbacks?.onError) callbacks.onError(msg);
        } finally {
          setLoading(false);
        }
      }
    },
    [
      otp,
      expectedOtp,
      expiresAt,
      secondsLeft,
      page,
      name,
      email,
      password,
      newPassword,
      confirmPassword,
    ]
  );

  return {
    otp,
    setOtp,
    expectedOtp,
    secondsLeft,
    formatTime,
    isExpired: secondsLeft <= 0,
    resendCooldown,
    loading,
    resending,
    error,
    setError,
    success,
    sendOtp,
    verifyAndProceed,
    // Password reset fields
    newPassword,
    setNewPassword,
    confirmPassword,
    setConfirmPassword,
    showPassword,
    toggleShowPassword: () => setShowPassword((prev) => !prev),
  };
}
