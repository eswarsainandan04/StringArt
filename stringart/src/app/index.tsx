import React, { useState, useEffect } from 'react';
import { Alert, View, ActivityIndicator } from 'react-native';
import Login from '@/components/login';
import Signup from '@/components/signup';
import PasswordOTP from '@/components/passwords';
import Dashboard from '@/components/dashboard';
import Profile from '@/components/profile';
import MyArts from '@/components/arts';
import Billing from '@/components/billing';
import StringGeneration from '@/components/generation';
import VoiceAssistantView from '@/components/generation/voice';
import ScriptsView from '@/components/generation/scripts';
import { NavTab } from '@/components/navbar';
import { CreatedArt } from '@/hooks/useStringGeneration';
import { TokenStorage } from '@/utils/tokenstorage';
import { Colors } from '@/constants/theme';

export default function AppEntry() {
  const [currentView, setCurrentView] = useState<'login' | 'signup' | 'passwords' | 'main'>('login');
  const [passwordFlowData, setPasswordFlowData] = useState<{
    page: 'verification' | 'reset';
    email: string;
    name?: string;
    password?: string;
    initialOtp?: string | null;
    initialExpiresAt?: number | null;
  } | null>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [activeTab, setActiveTab] = useState<NavTab>('studio');
  const [selectedArt, setSelectedArt] = useState<CreatedArt | null>(null);
  const [voiceArt, setVoiceArt] = useState<CreatedArt | null>(null);
  const [instructionsArt, setInstructionsArt] = useState<CreatedArt | null>(null);

  useEffect(() => {
    let isMounted = true;
    const checkAuth = async () => {
      try {
        const user = await TokenStorage.getUser();
        const token = await TokenStorage.getAccessToken();
        if (isMounted && user && token) {
          setCurrentView('main');
        }
      } catch (err) {
        console.warn('[AppEntry] Error checking auth:', err);
      } finally {
        if (isMounted) {
          setIsCheckingAuth(false);
        }
      }
    };

    checkAuth();
    return () => {
      isMounted = false;
    };
  }, []);

  if (isCheckingAuth) {
    return (
      <View style={{ flex: 1, backgroundColor: Colors.background || '#FAF7F2', justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color={Colors.primary || '#E0AA32'} />
      </View>
    );
  }

  if (currentView === 'passwords' && passwordFlowData) {
    return (
      <PasswordOTP
        page={passwordFlowData.page}
        email={passwordFlowData.email}
        name={passwordFlowData.name}
        password={passwordFlowData.password}
        initialOtp={passwordFlowData.initialOtp}
        initialExpiresAt={passwordFlowData.initialExpiresAt}
        onSuccess={() => {
          if (passwordFlowData.page === 'verification') {
            // User registered, credits allocated, tokens stored in TokenStorage
            setSelectedArt(null);
            setActiveTab('studio');
            setCurrentView('main');
          } else {
            // Password updated, return to login
            setCurrentView('login');
          }
          setPasswordFlowData(null);
        }}
        onNavigateBack={() => {
          if (passwordFlowData.page === 'verification') {
            setCurrentView('signup');
          } else {
            setCurrentView('login');
          }
          setPasswordFlowData(null);
        }}
      />
    );
  }

  if (currentView === 'signup') {
    return (
      <Signup
        onNavigateToLogin={() => setCurrentView('login')}
        onSignupSuccess={() => setCurrentView('login')}
        onNavigateToVerification={(data) => {
          setPasswordFlowData({
            page: 'verification',
            email: data.email,
            name: data.name,
            password: data.password,
            initialOtp: data.otp,
            initialExpiresAt: data.expiresAt,
          });
          setCurrentView('passwords');
        }}
      />
    );
  }

  if (currentView === 'main') {
    const handleLogout = () => {
      setSelectedArt(null);
      setVoiceArt(null);
      setInstructionsArt(null);
      setActiveTab('studio');
      setCurrentView('login');
    };

    // If an art project is actively being generated/edited, show StringGeneration UI
    if (selectedArt) {
      return (
        <StringGeneration
          art={selectedArt}
          onBack={() => setSelectedArt(null)}
          onNavigateBilling={() => {
            setSelectedArt(null);
            setActiveTab('billing');
          }}
          onSessionExpired={handleLogout}
        />
      );
    }

    // Direct Voice Assistant Screen
    if (voiceArt) {
      return (
        <VoiceAssistantView
          art={voiceArt}
          onBack={() => setVoiceArt(null)}
          onSessionExpired={handleLogout}
        />
      );
    }

    // Direct Manual Weaving Instructions PDF Screen
    if (instructionsArt) {
      return (
        <ScriptsView
          art={instructionsArt}
          onBack={() => setInstructionsArt(null)}
        />
      );
    }

    const handleTabChange = (tab: NavTab) => {
      setActiveTab(tab);
    };

    if (activeTab === 'billing') {
      return (
        <Billing
          onNavigateTab={handleTabChange}
        />
      );
    }

    if (activeTab === 'profile') {
      return (
        <Profile
          onNavigateTab={handleTabChange}
          onLogout={handleLogout}
        />
      );
    }

    if (activeTab === 'myarts') {
      return (
        <MyArts
          onNavigateTab={handleTabChange}
          onSelectArt={(art) => setSelectedArt(art)}
          onSessionExpired={handleLogout}
        />
      );
    }

    return (
      <Dashboard
        onNavigateTab={handleTabChange}
        onNavigateGeneration={(newArt) => setSelectedArt(newArt)}
        onOpenVoice={(art) => setVoiceArt(art)}
        onOpenInstructions={(art) => setInstructionsArt(art)}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <Login
      onNavigateToSignup={() => setCurrentView('signup')}
      onLoginSuccess={() => {
        setSelectedArt(null);
        setActiveTab('studio');
        setCurrentView('main');
      }}
      onNavigateToForgotPassword={(data) => {
        setPasswordFlowData({
          page: 'reset',
          email: data.email,
          initialOtp: data.otp,
          initialExpiresAt: data.expiresAt,
        });
        setCurrentView('passwords');
      }}
    />
  );
}
