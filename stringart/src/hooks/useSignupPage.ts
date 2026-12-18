import { useState, useCallback } from 'react';
import { BACKEND_URL } from '@/utils/config';

export function useSignupPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const toggleShowPassword = useCallback(() => {
    setShowPassword((prev) => !prev);
  }, []);

  const resetForm = useCallback(() => {
    setName('');
    setEmail('');
    setPassword('');
    setConfirmPassword('');
    setError(null);
    setSuccessMessage(null);
  }, []);

  const handleSignup = useCallback(
    async (
      onRequireVerification?: (data: {
        name: string;
        email: string;
        password: string;
        otp: string;
        expiresAt: number;
      }) => void
    ) => {
      setError(null);
      setSuccessMessage(null);

      // 1. Validations
      const trimmedName = name.trim();
      const trimmedEmail = email.trim();

      if (!trimmedName || trimmedName.length < 2) {
        setError('Name must be at least 2 characters long.');
        return;
      }

      if (!trimmedEmail) {
        setError('Please enter your email address.');
        return;
      }

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(trimmedEmail)) {
        setError('Please enter a valid email address.');
        return;
      }

      if (!password || password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }

      if (password !== confirmPassword) {
        setError('Passwords do not match. Please re-enter.');
        return;
      }

      setLoading(true);

      try {
        const response = await fetch(`${BACKEND_URL}/api/passwords/otp`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: trimmedEmail,
            page: 'verification',
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          const message =
            typeof data?.detail === 'string'
              ? data.detail
              : data?.detail?.[0]?.msg || 'Failed to send verification code. Please try again.';
          setError(message);
          return;
        }

        const expiresAt = Date.now() + (data.expires_in_seconds || 300) * 1000;

        if (onRequireVerification) {
          onRequireVerification({
            name: trimmedName,
            email: trimmedEmail,
            password,
            otp: data.otp,
            expiresAt,
          });
        }
      } catch (err: any) {
        setError(
          err.message || 'Unable to connect to the backend server. Make sure it is running.'
        );
      } finally {
        setLoading(false);
      }
    },
    [name, email, password, confirmPassword]
  );

  return {
    name,
    setName,
    email,
    setEmail,
    password,
    setPassword,
    confirmPassword,
    setConfirmPassword,
    showPassword,
    toggleShowPassword,
    loading,
    error,
    successMessage,
    handleSignup,
    resetForm,
    setError,
  };
}
