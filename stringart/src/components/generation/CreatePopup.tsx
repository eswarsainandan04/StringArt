import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Modal,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { Sparkles, X, AlertCircle } from 'lucide-react-native';
import { Colors, Shadows } from '@/constants/theme';
import { useStringGeneration, CreatedArt } from '@/hooks/useStringGeneration';

interface CreatePopupProps {
  visible: boolean;
  onClose: () => void;
  onArtCreated: (art: CreatedArt) => void;
  onSessionExpired?: () => void;
}

export default function CreatePopup({
  visible,
  onClose,
  onArtCreated,
  onSessionExpired,
}: CreatePopupProps) {
  const [artName, setArtName] = useState('');
  const { isCreating, createError, setCreateError, createArt } = useStringGeneration(onSessionExpired);

  const handleClose = () => {
    if (isCreating) return;
    setArtName('');
    setCreateError(null);
    onClose();
  };

  const handleCreate = async () => {
    const trimmed = artName.trim();
    if (!trimmed) {
      setCreateError('Please enter a name for your string art.');
      return;
    }

    const created = await createArt(trimmed);
    if (created) {
      setArtName('');
      onArtCreated(created);
    } else {
      Alert.alert(
        'This Name is already existed',
        'This Name is already existed'
      );
    }
  };

  return (
    <Modal
      visible={visible}
      transparent={true}
      animationType="fade"
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={styles.modalOverlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.modalCard, Shadows.card]}>
          {/* Header Row */}
          <View style={styles.headerRow}>
            <View style={styles.titleGroup}>
              <View style={styles.iconCircle}>
                <Sparkles size={16} color={Colors.primary} />
              </View>
              <Text style={styles.modalTitle}>New String Art</Text>
            </View>

            <TouchableOpacity
              style={styles.closeBtn}
              onPress={handleClose}
              disabled={isCreating}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <X size={16} color={Colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Prompt Label */}
          <Text style={styles.fieldLabel}>Enter your Art Name:</Text>

          {/* Text Input Field */}
          <TextInput
            style={styles.textInput}
            value={artName}
            onChangeText={(text) => {
              setArtName(text);
              if (createError) setCreateError(null);
            }}
            placeholder="e.g., Mona Lisa, Lord Shiva..."
            placeholderTextColor={Colors.textTertiary}
            autoFocus={true}
            editable={!isCreating}
            returnKeyType="done"
            onSubmitEditing={handleCreate}
          />

          {/* Error Message if any */}
          {createError && (
            <View style={styles.errorBox}>
              <AlertCircle size={14} color={Colors.error} />
              <Text style={styles.errorText}>{createError}</Text>
            </View>
          )}

          {/* Footer Actions */}
          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={handleClose}
              disabled={isCreating}
              activeOpacity={0.7}
            >
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.createBtn,
                (!artName.trim() || isCreating) && styles.createBtnDisabled,
              ]}
              onPress={handleCreate}
              disabled={!artName.trim() || isCreating}
              activeOpacity={0.85}
            >
              {isCreating ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.createBtnText}>Create</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 24,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
    gap: 16,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  titleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#FAF4E8',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#EFE7DA',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.text,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F3EFEA',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.text,
    marginTop: 2,
  },
  textInput: {
    height: 48,
    backgroundColor: '#FAF8F5',
    borderWidth: 1.5,
    borderColor: '#E2DDD5',
    borderRadius: 14,
    paddingHorizontal: 16,
    fontSize: 15,
    color: Colors.text,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.errorBg,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.errorBorder,
  },
  errorText: {
    fontSize: 12,
    color: Colors.error,
    flex: 1,
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 12,
    marginTop: 6,
  },
  cancelBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 9999,
  },
  cancelBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textSecondary,
  },
  createBtn: {
    backgroundColor: Colors.primary,
    height: 42,
    paddingHorizontal: 24,
    borderRadius: 9999,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: Colors.primary,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  createBtnDisabled: {
    opacity: 0.5,
  },
  createBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
