/**
 * Theme constants matching the clean cream & mustard gold UI aesthetic.
 */

import '@/global.css';
import { Platform } from 'react-native';

export const Colors = {
  // Canvas & Surfaces
  background: '#F4F0EA',        // Cream linen background
  card: '#FFFFFF',              // Pure white cards
  cardBorder: '#E8E2D8',        // Warm subtle outline
  
  // Brand & Action
  primary: '#E0AA32',           // Mustard gold 'Generate' button
  primaryHover: '#C99422',
  primaryText: '#FFFFFF',
  
  // Neutral Text
  text: '#1C1917',              // Stone-900 (Main headings/labels)
  textSecondary: '#78716C',     // Stone-500 (Subtitles/breadcrumbs)
  textTertiary: '#A8A29E',      // Placeholder text
  
  // Interactive Elements
  inputBg: '#FFFFFF',
  inputBorder: '#E5E0D8',
  inputFocusBorder: '#E0AA32',
  
  // Badges & Accents
  tagBg: '#F6EFE3',             // Badge background
  tagText: '#7C6947',           // Badge text
  tagBorder: '#EDE2D0',
  
  pillBg: '#FFFFFF',
  pillBorder: '#1C1917',        // Crisp dark outline for buttons like "+ New"
  pillBorderMuted: '#E2DDD5',   // Soft outline for "← Back"
  
  // Status Colors
  error: '#DC2626',
  errorBg: '#FEF2F2',
  errorBorder: '#FECACA',
  success: '#16A34A',
  successBg: '#F0FDF4',
  successBorder: '#BBF7D0',
} as const;

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const Radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  pill: 9999,
} as const;

export const Shadows = {
  card: Platform.select({
    web: {
      boxShadow: '0 4px 20px -2px rgba(28, 25, 23, 0.05), 0 2px 6px -1px rgba(28, 25, 23, 0.03)',
    },
    default: {
      shadowColor: '#1C1917',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.05,
      shadowRadius: 12,
      elevation: 2,
    },
  }),
  button: Platform.select({
    web: {
      boxShadow: '0 4px 12px rgba(224, 170, 50, 0.25)',
    },
    default: {
      shadowColor: '#E0AA32',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.25,
      shadowRadius: 8,
      elevation: 3,
    },
  }),
};
