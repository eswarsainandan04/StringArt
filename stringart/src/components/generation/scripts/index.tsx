import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Platform,
  Dimensions,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  TouchableWithoutFeedback,
  Keyboard,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { WebView } from 'react-native-webview';
import {
  ArrowLeft,
  Download,
  FileText,
  Layers,
  HardDrive,
  Sparkles,
  ExternalLink,
  X,
} from 'lucide-react-native';
import * as Linking from 'expo-linking';
import { Colors, Shadows } from '@/constants/theme';
import { CreatedArt } from '@/hooks/useStringGeneration';
import { useScriptView } from '@/hooks/useScriptView';

interface ScriptsViewProps {
  art: CreatedArt;
  onBack: () => void;
}

export default function ScriptsView({ art, onBack }: ScriptsViewProps) {
  const insets = useSafeAreaInsets();
  const {
    artName,
    fileSizeText,
    totalSteps,
    pdfUrl,
    viewerUrl,
    isLoading,
    isDownloading,
    downloadPdf,
  } = useScriptView(art);

  const [isNamingModalVisible, setIsNamingModalVisible] = useState(false);
  const [fileNameInput, setFileNameInput] = useState('');

  const handleOpenDownloadModal = () => {
    const defaultBaseName = (artName?.trim() || 'StringArt')
      .replace(/[^a-zA-Z0-9_\-\s]/g, '')
      .trim()
      .replace(/\s+/g, '_');
    setFileNameInput(`${defaultBaseName}_instructions`);
    setIsNamingModalVisible(true);
  };

  const handleConfirmDownload = () => {
    const chosenName = fileNameInput.trim() || 'StringArt_instructions';
    setIsNamingModalVisible(false);
    downloadPdf(chosenName);
  };

  const topPadding = Math.max(insets.top, Platform.OS === 'android' ? 36 : 16);
  const bottomPadding = insets.bottom > 0 ? insets.bottom + 8 : 12;

  // Local HTML5 PDF viewer source (runs 100% locally with zero Google Drive prompts)
  const webViewSource = { uri: viewerUrl };

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />

      {/* 1. TOP HEADER BAR */}
      <View style={[styles.header, { paddingTop: topPadding + 8 }]}>
        <TouchableOpacity
          style={[styles.backBtn, Shadows.card]}
          onPress={onBack}
          activeOpacity={0.75}
        >
          <ArrowLeft size={16} color={Colors.text} />
          <Text style={styles.backBtnText}>Studio</Text>
        </TouchableOpacity>

        <View style={styles.headerTitleContainer}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            Weaving Instructions
          </Text>
          <Text style={styles.headerSubtitle}>Linear Step-by-Step PDF</Text>
        </View>

        <TouchableOpacity
          style={[styles.externalBtn, Shadows.card]}
          onPress={() => Linking.openURL(pdfUrl)}
          activeOpacity={0.75}
          accessibilityLabel="Open in browser"
        >
          <ExternalLink size={16} color={Colors.textSecondary} />
        </TouchableOpacity>
      </View>

      {/* 2. PDF VIEWER / SHOWCASE AREA */}
      <View style={styles.viewerContainer}>
        {Platform.OS === 'web' ? (
          // Web iframe rendering local PDF.js viewer
          <iframe
            src={viewerUrl}
            style={{
              width: '100%',
              height: '100%',
              border: 'none',
              borderRadius: 14,
            }}
            title="Manual Weaving Instructions PDF"
          />
        ) : (
          // Mobile WebView rendering local PDF.js viewer (offline & no Google Drive)
          <WebView
            source={webViewSource}
            style={styles.webView}
            startInLoadingState={true}
            renderLoading={() => (
              <View style={styles.loadingOverlay}>
                <ActivityIndicator size="large" color={Colors.primary} />
                <Text style={styles.loadingText}>Rendering PDF Instructions...</Text>
              </View>
            )}
            renderError={() => (
              <View style={styles.loadingOverlay}>
                <FileText size={40} color={Colors.primary} />
                <Text style={[styles.loadingText, { marginTop: 10, fontWeight: '600' }]}>
                  PDF Ready for Viewing
                </Text>
                <TouchableOpacity
                  style={[styles.downloadBtn, { marginTop: 14, paddingHorizontal: 16 }]}
                  onPress={() => Linking.openURL(pdfUrl)}
                  activeOpacity={0.8}
                >
                  <ExternalLink size={15} color="#FFFFFF" />
                  <Text style={[styles.downloadBtnText, { fontSize: 13, marginLeft: 6 }]}>
                    Open in External Viewer
                  </Text>
                </TouchableOpacity>
              </View>
            )}
            scalesPageToFit={true}
            originWhitelist={['*']}
            mixedContentMode="always"
            javaScriptEnabled={true}
            domStorageEnabled={true}
            allowFileAccess={true}
            allowFileAccessFromFileURLs={true}
            allowUniversalAccessFromFileURLs={true}
          />
        )}
      </View>

      {/* 3. METADATA SUMMARY & ACTION BAR */}
      <View style={[styles.bottomCard, Shadows.card, { paddingBottom: bottomPadding }]}>
        {/* Metadata Details */}
        <View style={styles.metadataRow}>
          <View style={styles.metaItem}>
            <View style={[styles.metaIconWrap, { backgroundColor: '#F3E8FF' }]}>
              <Sparkles size={14} color="#7E22CE" />
            </View>
            <View style={styles.metaTextGroup}>
              <Text style={styles.metaLabel}>Art Name</Text>
              <Text style={styles.metaValue} numberOfLines={1}>
                {artName}
              </Text>
            </View>
          </View>

          <View style={styles.metaItem}>
            <View style={[styles.metaIconWrap, { backgroundColor: '#E0F2FE' }]}>
              <HardDrive size={14} color="#0284C7" />
            </View>
            <View style={styles.metaTextGroup}>
              <Text style={styles.metaLabel}>File Size</Text>
              <Text style={styles.metaValue}>{fileSizeText}</Text>
            </View>
          </View>

          <View style={styles.metaItem}>
            <View style={[styles.metaIconWrap, { backgroundColor: '#FEF3C7' }]}>
              <Layers size={14} color="#B45309" />
            </View>
            <View style={styles.metaTextGroup}>
              <Text style={styles.metaLabel}>Total Steps</Text>
              <Text style={styles.metaValue}>{totalSteps.toLocaleString()} Lines</Text>
            </View>
          </View>
        </View>

        {/* 4. PROMINENT DOWNLOAD BUTTON */}
        <TouchableOpacity
          style={[styles.downloadBtn, Shadows.button]}
          onPress={handleOpenDownloadModal}
          disabled={isDownloading}
          activeOpacity={0.85}
        >
          {isDownloading ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Download size={18} color="#FFFFFF" />
          )}
          <Text style={styles.downloadBtnText}>
            {isDownloading ? 'Downloading...' : 'Download Instructions PDF'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* 5. USER FILE NAMING & EXPLORER MODAL */}
      <Modal
        visible={isNamingModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setIsNamingModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBackdrop}
        >
          <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
            <View style={styles.modalCenterContainer}>
              <View style={[styles.modalCard, Shadows.card]}>
                {/* Modal Header */}
                <View style={styles.modalHeaderRow}>
                  <View style={styles.modalIconBadge}>
                    <FileText size={18} color="#D97706" />
                  </View>
                  <Text style={styles.modalTitle}>Save PDF to Device</Text>
                  <TouchableOpacity
                    style={styles.modalCloseBtn}
                    onPress={() => setIsNamingModalVisible(false)}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                  >
                    <X size={18} color="#9CA3AF" />
                  </TouchableOpacity>
                </View>

                <Text style={styles.modalSubtitle}>
                  Enter a file name for your weaving manual. You can choose any folder in your device's file manager on the next step.
                </Text>

                {/* Input with .pdf extension badge */}
                <View style={styles.inputContainer}>
                  <TextInput
                    style={styles.textInput}
                    value={fileNameInput}
                    onChangeText={setFileNameInput}
                    placeholder="Enter file name"
                    placeholderTextColor="#9CA3AF"
                    autoFocus={true}
                    selectTextOnFocus={true}
                    returnKeyType="done"
                    onSubmitEditing={handleConfirmDownload}
                  />
                  <View style={styles.extensionBadge}>
                    <Text style={styles.extensionText}>.pdf</Text>
                  </View>
                </View>

                {/* Modal Buttons */}
                <View style={styles.modalActionsRow}>
                  <TouchableOpacity
                    style={styles.modalCancelBtn}
                    onPress={() => setIsNamingModalVisible(false)}
                    activeOpacity={0.75}
                  >
                    <Text style={styles.modalCancelText}>Cancel</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.modalSaveBtn,
                      !fileNameInput.trim() && { opacity: 0.5 },
                    ]}
                    onPress={handleConfirmDownload}
                    disabled={!fileNameInput.trim()}
                    activeOpacity={0.85}
                  >
                    <Download size={15} color="#FFFFFF" />
                    <Text style={styles.modalSaveText}>Choose Folder</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </TouchableWithoutFeedback>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FAF7F2',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: '#FAF7F2',
    borderBottomWidth: 1,
    borderBottomColor: '#ECE6DC',
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#ECE6DC',
  },
  backBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.text,
  },
  headerTitleContainer: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1C1917',
  },
  headerSubtitle: {
    fontSize: 11,
    color: '#78716C',
    marginTop: 1,
  },
  externalBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#ECE6DC',
  },

  /* PDF Viewer Area */
  viewerContainer: {
    flex: 1,
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 8,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E7E2DA',
    overflow: 'hidden',
  },
  webView: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#FAF7F2',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#78716C',
  },

  /* Bottom Metadata & Download Card */
  bottomCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#ECE6DC',
  },
  metadataRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    gap: 8,
  },
  metaItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  metaIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metaTextGroup: {
    flex: 1,
  },
  metaLabel: {
    fontSize: 10,
    fontWeight: '500',
    color: '#78716C',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  metaValue: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#1C1917',
    marginTop: 1,
  },

  /* Download Button */
  downloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    paddingVertical: 14,
    borderRadius: 14,
  },
  downloadBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },

  /* File Naming Modal Styles */
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCenterContainer: {
    width: '100%',
    maxWidth: 400,
    alignItems: 'center',
  },
  modalCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 8,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  modalIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  modalTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
    color: '#1C1917',
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalSubtitle: {
    fontSize: 13,
    color: '#6B7280',
    lineHeight: 18,
    marginBottom: 16,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    borderRadius: 12,
    backgroundColor: '#F9FAFB',
    paddingHorizontal: 12,
    marginBottom: 20,
  },
  textInput: {
    flex: 1,
    fontSize: 14,
    color: '#111827',
    paddingVertical: 10,
  },
  extensionBadge: {
    backgroundColor: '#E5E7EB',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    marginLeft: 6,
  },
  extensionText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4B5563',
  },
  modalActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  modalCancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#6B7280',
  },
  modalSaveBtn: {
    flex: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: Colors.primary,
  },
  modalSaveText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
