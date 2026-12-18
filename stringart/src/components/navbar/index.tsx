import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform, StatusBar } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Home, Palette, Coins, User } from 'lucide-react-native';
import { Colors } from '@/constants/theme';

export type NavTab = 'studio' | 'myarts' | 'billing' | 'profile';

interface NavbarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
}

interface NavItemConfig {
  key: NavTab;
  label: string;
  icon: React.ComponentType<{ size: number; color: string; strokeWidth?: number }>;
}

const NAV_ITEMS: NavItemConfig[] = [
  { key: 'studio', label: 'Studio', icon: Home },
  { key: 'myarts', label: 'My Arts', icon: Palette },
  { key: 'billing', label: 'Billing', icon: Coins },
  { key: 'profile', label: 'Profile', icon: User },
];

export default function Navbar({ activeTab, onSelectTab }: NavbarProps) {
  const insets = useSafeAreaInsets();
  
  // Flexible clearance: sits neatly above the mobile buttons (< O |||),
  // gesture bar, or iOS home indicator with a comfortable, tiny floating gap across all devices
  const bottomInset = insets.bottom > 0 ? insets.bottom + 10 : 14;

  return (
    <View
      style={[
        styles.floatingContainer,
        { bottom: bottomInset },
      ]}
      pointerEvents="box-none"
    >
      <View style={styles.floatingPill}>
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.key;
          const Icon = item.icon;

          return (
            <TouchableOpacity
              key={item.key}
              style={styles.navItem}
              onPress={() => onSelectTab(item.key)}
              activeOpacity={0.75}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
            >
              {/* Highlighted Capsule behind Active Icon (as in reference image) */}
              <View style={[styles.iconWrapper, isActive && styles.activeIconCapsule]}>
                <Icon
                  size={19}
                  color={isActive ? '#6B4D06' : Colors.textSecondary}
                  strokeWidth={isActive ? 2.2 : 1.8}
                />
              </View>
              <Text style={[styles.navLabel, isActive && styles.activeNavLabel]}>
                {item.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  floatingContainer: {
    position: 'absolute',
    left: 18,
    right: 18,
    alignItems: 'center',
    zIndex: 999,
  },
  floatingPill: {
    width: '100%',
    maxWidth: 420,
    height: 66,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: '#FFFFFF',
    borderRadius: 33,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: '#ECE6DC',
    // Floating elevation shadow
    shadowColor: '#1C1917',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 12,
  },
  navItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    gap: 3,
  },
  iconWrapper: {
    width: 46,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeIconCapsule: {
    backgroundColor: '#F5ECCF', // Warm golden pill highlight matching reference
  },
  navLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: Colors.textSecondary,
    letterSpacing: -0.2,
  },
  activeNavLabel: {
    color: '#735005',
    fontWeight: '700',
  },
});
