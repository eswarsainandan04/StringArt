import { useState, useCallback } from 'react';
import { TokenStorage } from '@/utils/tokenstorage';
import { BACKEND_URL } from '@/utils/config';

export interface LoginResult {
  access_token: string;
  refresh_token: string;
  token_type: string;
  user: {
    user_id: string;
    name: string;
    email: string;
  };
}

export function useLoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const toggleShowPassword = useCallback(() => {
    setShowPassword((prev) => !prev);
  }, []);

  const resetForm = useCallback(() => {
    setEmail('');
    setPassword('');
    setError(null);
    setSuccessMessage(null);
  }, []);

  const handleLogin = useCallback(
    async (onSuccess?: (data: LoginResult) => void) => {
      setError(null);
      setSuccessMessage(null);

      // 1. Validation
      const trimmedEmail = email.trim();
      if (!trimmedEmail) {
        setError('Please enter your email address.');
        return;
      }

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(trimmedEmail)) {
        setError('Please enter a valid email address.');
        return;
      }

      if (!password) {
        setError('Please enter your password.');
        return;
      }

      setLoading(true);

      try {
        const response = await fetch(`${BACKEND_URL}/api/auth/login`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: trimmedEmail,
            password,
          }),
        });

        const data = await response.json();

        if (!response.ok) {
          const message =
            typeof data?.detail === 'string'
              ? data.detail
              : data?.detail?.[0]?.msg || 'Login failed. Please check your credentials.';
          setError(message);
          return;
        }

        // Save tokens & profile to device storage
        await TokenStorage.saveAuth(data);

        setSuccessMessage('Login successful! Redirecting...');

        if (onSuccess) {
          onSuccess(data);
        }
      } catch (err: any) {
        setError(
          err.message || 'Unable to connect to the backend server. Make sure it is running.'
        );
      } finally {
        setLoading(false);
      }
    },
    [email, password]
  );

  return {
    email,
    setEmail,
    password,
    setPassword,
    showPassword,
    toggleShowPassword,
    loading,
    error,
    successMessage,
    handleLogin,
    resetForm,
    setError,
  };
}
