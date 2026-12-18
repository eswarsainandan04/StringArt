import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  Image,
  ActivityIndicator,
  RefreshControl,
  Platform,
  Modal,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import {
  ArrowLeft,
  Sparkles,
  Clock,
  ChevronRight,
  RotateCw,
  Palette,
  Image as ImageIcon,
  CheckCircle2,
  AlertCircle,
  Trash2,
  X,
  Coins,
  Eye,
  Search,
  ArrowUpDown,
} from 'lucide-react-native';
import { Colors, Shadows } from '@/constants/theme';
import Navbar, { NavTab } from '@/components/navbar';
import { useArtsView, ArtItem } from '@/hooks/useArtsView';
import { CreatedArt } from '@/hooks/useStringGeneration';
import { useWallet } from '@/hooks/useWallet';
import { BACKEND_URL } from '@/utils/config';

export type ArtCategory = 'all' | 'completed' | 'preview' | 'image_ready' | 'empty_project';
export type SortOrder = 'newest' | 'oldest';

export function getArtType(item: ArtItem): 'completed' | 'preview' | 'image_ready' | 'empty_project' {
  if (item.is_completed || item.is_unlock) {
    return 'completed';
  }
  if (item.has_gcode || item.gcode || item.gcode_url) {
    return 'preview';
  }
  if (item.image_url || item.canvas_image_url || item.original_image_url) {
    return 'image_ready';
  }
  return 'empty_project';
}

interface MyArtsProps {
  onNavigateTab: (tab: NavTab) => void;
  onSelectArt: (art: CreatedArt) => void;
  onSessionExpired?: () => void;
}

export default function MyArts({
  onNavigateTab,
  onSelectArt,
  onSessionExpired,
}: MyArtsProps) {
  const insets = useSafeAreaInsets();
  const {
    allArts,
    completedArts,
    pendingArts,
    isLoading,
    isRefreshing,
    isDeletingId,
    error,
    refresh,
    deleteArt,
    loadArtProject,
  } = useArtsView(onSessionExpired);

  const { wallet, refreshWallet } = useWallet();

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedFilter, setSelectedFilter] = useState<ArtCategory>('all');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');
  const [loadingArtId, setLoadingArtId] = useState<string | null>(null);
  const [artToDelete, setArtToDelete] = useState<ArtItem | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const topPadding = Math.max(insets.top, Platform.OS === 'android' ? 36 : 16);
  // Bottom padding to clear floating Navbar
  const bottomPadding = (insets.bottom > 0 ? insets.bottom : 0) + 84;

  const handleCardPress = async (item: ArtItem) => {
    try {
      setLoadingArtId(item.art_id);
      const fullArt = await loadArtProject(item);
      if (fullArt) {
        onSelectArt(fullArt);
      }
    } finally {
      setLoadingArtId(null);
    }
  };

  const handleDeletePress = (item: ArtItem) => {
    setDeleteError(null);
    setArtToDelete(item);
  };

  const handleConfirmDelete = async () => {
    if (!artToDelete) return;
    try {
      setDeleteError(null);
      await deleteArt(artToDelete.art_id);
      setArtToDelete(null);
    } catch (err: any) {
      setDeleteError(err.message || 'Failed to delete art project. Please try again.');
    }
  };

  const allItems = useMemo(() => {
    if (allArts && allArts.length > 0) return allArts;
    return [...completedArts, ...pendingArts];
  }, [allArts, completedArts, pendingArts]);

  const counts = useMemo(() => {
    let completed = 0;
    let preview = 0;
    let imageReady = 0;
    let emptyProject = 0;

    for (const item of allItems) {
      const type = getArtType(item);
      if (type === 'completed') completed++;
      else if (type === 'preview') preview++;
      else if (type === 'image_ready') imageReady++;
      else emptyProject++;
    }

    return {
      all: allItems.length,
      completed,
      preview,
      image_ready: imageReady,
      empty_project: emptyProject,
    };
  }, [allItems]);

  const filteredAndSortedArts = useMemo(() => {
    let list = allItems;

    // 1. Category Filter
    if (selectedFilter !== 'all') {
      list = list.filter((item) => getArtType(item) === selectedFilter);
    }

    // 2. Search Query Filter
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter((item) => {
        const nameMatch = item.art_name?.toLowerCase().includes(q);
        const idMatch = item.art_id?.toLowerCase().includes(q);
        return Boolean(nameMatch || idMatch);
      });
    }

    // 3. Sort by Time (created_at)
    return [...list].sort((a, b) => {
      const timeA = a.created_at ? new Date(a.created_at).getTime() : 0;
      const timeB = b.created_at ? new Date(b.created_at).getTime() : 0;
      return sortOrder === 'newest' ? timeB - timeA : timeA - timeB;
    });
  }, [allItems, selectedFilter, searchQuery, sortOrder]);

  const renderArtItem = ({ item }: { item: ArtItem }) => {
    const isItemLoading = loadingArtId === item.art_id;
    const isItemDeleting = isDeletingId === item.art_id;
    const thumbnailUri = item.canvas_image_url || item.image_url;
    const fullThumbnailUri =
      thumbnailUri &&
      (thumbnailUri.startsWith('http://') || thumbnailUri.startsWith('https://')
        ? thumbnailUri
        : `${BACKEND_URL}${thumbnailUri}`);

    const artType = getArtType(item);

    const formattedDate = item.created_at
      ? new Date(item.created_at).toLocaleDateString(undefined, {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        })
      : null;

    return (
      <TouchableOpacity
        style={[styles.artCard, Shadows.card]}
        onPress={() => handleCardPress(item)}
        activeOpacity={0.8}
        disabled={isItemLoading || isItemDeleting}
      >
        {/* Left: Circular Image / Icon Preview */}
        <View style={styles.thumbnailRing}>
          {fullThumbnailUri ? (
            <Image
              source={{ uri: fullThumbnailUri }}
              style={styles.thumbnailImage}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.thumbnailPlaceholder}>
              {artType === 'completed' ? (
                <CheckCircle2 size={20} color="#059669" strokeWidth={2.2} />
              ) : artType === 'preview' ? (
                <Eye size={20} color="#C2410C" strokeWidth={2.2} />
              ) : artType === 'image_ready' ? (
                <ImageIcon size={20} color="#1D4ED8" strokeWidth={2.2} />
              ) : (
                <Palette size={20} color="#78716C" strokeWidth={2.2} />
              )}
            </View>
          )}

          {/* Mini Status Badge Indicator on thumbnail */}
          <View
            style={[
              styles.statusDotBadge,
              artType === 'completed'
                ? styles.statusDotCompleted
                : artType === 'preview'
                ? styles.statusDotPreview
                : artType === 'image_ready'
                ? styles.statusDotImageReady
                : styles.statusDotEmptyProject,
            ]}
          />
        </View>

        {/* Middle: Title & Metadata */}
        <View style={styles.cardContent}>
          <Text style={styles.cardTitle} numberOfLines={1}>
            {item.art_name}
          </Text>

          <View style={styles.badgeRow}>
            {artType === 'completed' && (
              <View style={styles.completedBadge}>
                <CheckCircle2 size={11.5} color="#047857" strokeWidth={2.4} />
                <Text style={styles.completedBadgeText}>Completed</Text>
              </View>
            )}

            {artType === 'preview' && (
              <View style={styles.previewBadge}>
                <Eye size={11.5} color="#C2410C" strokeWidth={2.2} />
                <Text style={styles.previewBadgeText}>Preview</Text>
              </View>
            )}

            {artType === 'image_ready' && (
              <View style={styles.imageReadyBadge}>
                <ImageIcon size={11.5} color="#1D4ED8" strokeWidth={2.2} />
                <Text style={styles.imageReadyBadgeText}>Image Ready</Text>
              </View>
            )}

            {artType === 'empty_project' && (
              <View style={styles.emptyProjectBadge}>
                <Palette size={11.5} color="#57534E" strokeWidth={2.2} />
                <Text style={styles.emptyProjectBadgeText}>Empty Project</Text>
              </View>
            )}
          </View>

          {formattedDate && (
            <Text style={styles.dateText}>Created {formattedDate}</Text>
          )}
        </View>

        {/* Right: Actions (Delete Button + Chevron / Loading) */}
        <View style={styles.actionColumn}>
          {/* Delete Button */}
          <TouchableOpacity
            style={styles.deleteBtn}
            onPress={(e) => {
              e.stopPropagation?.();
              handleDeletePress(item);
            }}
            activeOpacity={0.7}
            disabled={isItemLoading || isItemDeleting}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel={`Delete ${item.art_name}`}
          >
            {isItemDeleting ? (
              <ActivityIndicator size="small" color="#DC2626" />
            ) : (
              <Trash2 size={15} color="#DC2626" />
            )}
          </TouchableOpacity>

          {isItemLoading ? (
            <ActivityIndicator size="small" color={Colors.primary} />
          ) : (
            <View style={styles.chevronWrapper}>
              <ChevronRight size={18} color="#A8A29E" />
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  const renderEmptyState = () => {
    let title = 'No Arts Yet';
    let subtitle = 'Created string art projects will appear here for instant preview and regeneration.';
    let actionText = 'Go to Studio';
    let onAction = () => onNavigateTab('studio');

    if (searchQuery.trim()) {
      title = 'No Projects Found';
      subtitle = `No projects match "${searchQuery}". Try a different search term or clear the filter.`;
      actionText = 'Clear Search';
      onAction = () => {
        setSearchQuery('');
        setSelectedFilter('all');
      };
    } else if (selectedFilter === 'completed') {
      title = 'No Completed Arts';
      subtitle = 'Unlocked string arts with generated G-code and weaving steps will appear here.';
      actionText = 'Show All Projects';
      onAction = () => setSelectedFilter('all');
    } else if (selectedFilter === 'preview') {
      title = 'No Arts in Preview Step';
      subtitle = 'Arts with generated patterns awaiting unlock will appear here.';
      actionText = 'Show All Projects';
      onAction = () => setSelectedFilter('all');
    } else if (selectedFilter === 'image_ready') {
      title = 'No Image Ready Projects';
      subtitle = 'Projects with uploaded images awaiting string generation will appear here.';
      actionText = 'Show All Projects';
      onAction = () => setSelectedFilter('all');
    } else if (selectedFilter === 'empty_project') {
      title = 'No Empty Projects';
      subtitle = 'New projects created without an uploaded photo will appear here.';
      actionText = 'Show All Projects';
      onAction = () => setSelectedFilter('all');
    }

    return (
      <View style={styles.emptyContainer}>
        <View style={styles.emptyIconCircle}>
          {selectedFilter === 'completed' ? (
            <CheckCircle2 size={32} color="#059669" />
          ) : selectedFilter === 'preview' ? (
            <Eye size={32} color="#C2410C" />
          ) : selectedFilter === 'image_ready' ? (
            <ImageIcon size={32} color="#1D4ED8" />
          ) : selectedFilter === 'empty_project' ? (
            <Palette size={32} color="#78716C" />
          ) : (
            <Sparkles size={32} color="#735005" />
          )}
        </View>
        <Text style={styles.emptyTitle}>{title}</Text>
        <Text style={styles.emptySubtitle}>{subtitle}</Text>
        <TouchableOpacity
          style={[styles.emptyActionBtn, Shadows.card]}
          onPress={onAction}
          activeOpacity={0.8}
        >
          <Text style={styles.emptyActionText}>{actionText}</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />

      {/* Top Bar Header */}
      <View style={[styles.headerContainer, { paddingTop: topPadding + 8 }]}>
        <View style={styles.headerRow}>
          <TouchableOpacity
            style={[styles.backBtn, Shadows.card]}
            onPress={() => onNavigateTab('studio')}
            activeOpacity={0.75}
          >
            <ArrowLeft size={16} color={Colors.text} />
            <Text style={styles.backBtnText}>Studio</Text>
          </TouchableOpacity>

          <View style={styles.headerRightGroup}>
            {/* Buy Credits Pill */}
            <TouchableOpacity
              style={styles.creditsPill}
              onPress={() => onNavigateTab('billing')}
              activeOpacity={0.8}
            >
              <Coins size={13} color="#8A660C" />
              <Text style={styles.creditsCount}>
                {wallet !== null ? `${wallet} ${wallet === 1 ? 'Credit' : 'Credits'}` : '...'}
              </Text>
              <View style={styles.creditsAddBadge}>
                <Text style={styles.creditsAddText}>+ Buy</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.refreshBtn, Shadows.card]}
              onPress={() => {
                refresh();
                refreshWallet();
              }}
              activeOpacity={0.75}
              disabled={isLoading || isRefreshing}
            >
              <RotateCw size={15} color={Colors.textSecondary} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Spacious Page Title & Project Count */}
        <View style={styles.titleSection}>
          <View>
            <Text style={styles.pageTitle}>My Arts</Text>
            <Text style={styles.pageSubtitle}>Saved Projects & Generations</Text>
          </View>
          <View style={styles.artCountBadge}>
            <Text style={styles.artCountText}>
              {filteredAndSortedArts.length} {filteredAndSortedArts.length === 1 ? 'Project' : 'Projects'}
            </Text>
          </View>
        </View>

        {/* Search Bar & Sort Option by Time */}
        <View style={styles.searchSortRow}>
          <View style={[styles.searchInputContainer, Shadows.card]}>
            <Search size={16} color="#78716C" />
            <TextInput
              style={styles.searchInput}
              placeholder="Search projects..."
              placeholderTextColor="#A8A29E"
              value={searchQuery}
              onChangeText={setSearchQuery}
              returnKeyType="search"
              autoCapitalize="none"
              autoCorrect={false}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity
                onPress={() => setSearchQuery('')}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                activeOpacity={0.7}
              >
                <X size={15} color="#78716C" />
              </TouchableOpacity>
            )}
          </View>

          {/* Sort Option Button */}
          <TouchableOpacity
            style={[styles.sortButton, Shadows.card]}
            onPress={() => setSortOrder((prev) => (prev === 'newest' ? 'oldest' : 'newest'))}
            activeOpacity={0.75}
          >
            <ArrowUpDown size={14} color="#854D0E" strokeWidth={2.2} />
            <Text style={styles.sortButtonText}>
              {sortOrder === 'newest' ? 'Newest' : 'Oldest'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Filter Buttons: All, Completed, Preview, Image Ready, Empty Project */}
        <View style={styles.filterScrollWrapper}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterChipsRow}
          >
            {/* All Filter */}
            <TouchableOpacity
              style={[
                styles.filterChip,
                selectedFilter === 'all' && styles.filterChipActive,
              ]}
              onPress={() => setSelectedFilter('all')}
              activeOpacity={0.75}
            >
              <Text
                style={[
                  styles.filterChipText,
                  selectedFilter === 'all' && styles.filterChipTextActive,
                ]}
              >
                All
              </Text>
            </TouchableOpacity>

            {/* Completed Filter */}
            <TouchableOpacity
              style={[
                styles.filterChip,
                selectedFilter === 'completed' && styles.filterChipActiveCompleted,
              ]}
              onPress={() => setSelectedFilter('completed')}
              activeOpacity={0.75}
            >
              <CheckCircle2
                size={13}
                color={selectedFilter === 'completed' ? '#047857' : '#059669'}
                strokeWidth={2.4}
              />
              <Text
                style={[
                  styles.filterChipText,
                  selectedFilter === 'completed' && styles.filterChipTextActiveCompleted,
                ]}
              >
                Completed
              </Text>
            </TouchableOpacity>

            {/* Preview Filter */}
            <TouchableOpacity
              style={[
                styles.filterChip,
                selectedFilter === 'preview' && styles.filterChipActivePreview,
              ]}
              onPress={() => setSelectedFilter('preview')}
              activeOpacity={0.75}
            >
              <Eye
                size={13}
                color={selectedFilter === 'preview' ? '#C2410C' : '#EA580C'}
                strokeWidth={2.2}
              />
              <Text
                style={[
                  styles.filterChipText,
                  selectedFilter === 'preview' && styles.filterChipTextActivePreview,
                ]}
              >
                Preview
              </Text>
            </TouchableOpacity>

            {/* Image Ready Filter */}
            <TouchableOpacity
              style={[
                styles.filterChip,
                selectedFilter === 'image_ready' && styles.filterChipActiveImageReady,
              ]}
              onPress={() => setSelectedFilter('image_ready')}
              activeOpacity={0.75}
            >
              <ImageIcon
                size={13}
                color={selectedFilter === 'image_ready' ? '#1D4ED8' : '#2563EB'}
                strokeWidth={2.2}
              />
              <Text
                style={[
                  styles.filterChipText,
                  selectedFilter === 'image_ready' && styles.filterChipTextActiveImageReady,
                ]}
              >
                Image Ready
              </Text>
            </TouchableOpacity>

            {/* Empty Project Filter */}
            <TouchableOpacity
              style={[
                styles.filterChip,
                selectedFilter === 'empty_project' && styles.filterChipActiveEmptyProject,
              ]}
              onPress={() => setSelectedFilter('empty_project')}
              activeOpacity={0.75}
            >
              <Palette
                size={13}
                color={selectedFilter === 'empty_project' ? '#44403C' : '#78716C'}
                strokeWidth={2.2}
              />
              <Text
                style={[
                  styles.filterChipText,
                  selectedFilter === 'empty_project' && styles.filterChipTextActiveEmptyProject,
                ]}
              >
                Empty Project
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>

      {/* Main Content Area */}
      {isLoading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Loading your arts...</Text>
        </View>
      ) : error ? (
        <View style={styles.centerContainer}>
          <AlertCircle size={36} color="#DC2626" />
          <Text style={styles.errorTitle}>Could not load arts</Text>
          <Text style={styles.errorSubtitle}>{error}</Text>
          <TouchableOpacity
            style={[styles.retryBtn, Shadows.card]}
            onPress={() => refresh()}
            activeOpacity={0.8}
          >
            <Text style={styles.retryBtnText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={filteredAndSortedArts}
          keyExtractor={(item) => item.art_id}
          renderItem={renderArtItem}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: bottomPadding },
          ]}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={renderEmptyState}
          refreshControl={
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={async () => {
                await Promise.all([refresh(), refreshWallet()]);
              }}
              colors={[Colors.primary]}
              tintColor={Colors.primary}
            />
          }
        />
      )}

      {/* Confirmation Modal for Art Deletion */}
      <Modal
        visible={artToDelete !== null}
        transparent={true}
        animationType="fade"
        onRequestClose={() => {
          if (!isDeletingId) setArtToDelete(null);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, Shadows.card]}>
            {/* Top Close Button */}
            <TouchableOpacity
              style={styles.modalCloseBtn}
              onPress={() => setArtToDelete(null)}
              disabled={Boolean(isDeletingId)}
              activeOpacity={0.7}
            >
              <X size={18} color="#78716C" />
            </TouchableOpacity>

            {/* Warning Trash Icon Badge */}
            <View style={styles.modalIconRing}>
              <Trash2 size={24} color="#DC2626" />
            </View>

            <Text style={styles.modalTitle}>Delete Artwork?</Text>

            <Text style={styles.modalSubtitle}>
              Are you sure you want to permanently delete{' '}
              <Text style={styles.modalArtNameBold}>
                "{artToDelete?.art_name}"
              </Text>
              ?
            </Text>

            {deleteError && (
              <View style={styles.modalErrorBox}>
                <AlertCircle size={14} color="#DC2626" />
                <Text style={styles.modalErrorText}>{deleteError}</Text>
              </View>
            )}

            {/* Modal Actions */}
            <View style={styles.modalActionsRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setArtToDelete(null)}
                disabled={Boolean(isDeletingId)}
                activeOpacity={0.8}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.modalConfirmDeleteBtn,
                  isDeletingId ? styles.modalBtnDisabled : null,
                ]}
                onPress={handleConfirmDelete}
                disabled={Boolean(isDeletingId)}
                activeOpacity={0.85}
              >
                {isDeletingId ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Trash2 size={16} color="#FFFFFF" />
                    <Text style={styles.modalConfirmDeleteText}>Yes, Delete</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Floating Bottom Navigation Bar */}
      <Navbar activeTab="myarts" onSelectTab={onNavigateTab} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#FAF7F2',
  },
  headerContainer: {
    backgroundColor: '#FAF7F2',
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#ECE6DC',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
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
    fontSize: 12,
    fontWeight: '600',
    color: Colors.text,
  },
  headerRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  creditsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingVertical: 5,
    paddingLeft: 10,
    paddingRight: 5,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: '#E5CA80',
    gap: 5,
  },
  creditsCount: {
    fontSize: 12,
    fontWeight: '700',
    color: '#7A5806',
  },
  creditsAddBadge: {
    backgroundColor: Colors.primary,
    paddingVertical: 2,
    paddingHorizontal: 7,
    borderRadius: 9999,
  },
  creditsAddText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  titleSection: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    paddingHorizontal: 2,
  },
  pageTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#1C1917',
    letterSpacing: -0.4,
  },
  pageSubtitle: {
    fontSize: 12,
    color: '#78716C',
    marginTop: 2,
  },
  artCountBadge: {
    backgroundColor: '#FAF2DF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E8D5A3',
  },
  artCountText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#735005',
  },
  refreshBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#ECE6DC',
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* Search Bar & Sort Option */
  searchSortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    marginBottom: 10,
  },
  searchInputContainer: {
    flex: 1,
    height: 42,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#ECE6DC',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    color: '#1C1917',
    paddingVertical: 0,
  },
  sortButton: {
    height: 42,
    paddingHorizontal: 12,
    backgroundColor: '#FFFDF7',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FDE68A',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sortButtonText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#854D0E',
  },

  /* Horizontal Filter Buttons */
  filterScrollWrapper: {
    marginHorizontal: -20,
    marginBottom: 4,
  },
  filterChipsRow: {
    paddingHorizontal: 20,
    paddingVertical: 2,
    gap: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6.5,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#ECE6DC',
  },
  filterChipActive: {
    backgroundColor: '#FEF3C7',
    borderColor: '#F59E0B',
  },
  filterChipActiveCompleted: {
    backgroundColor: '#ECFDF5',
    borderColor: '#10B981',
  },
  filterChipActivePreview: {
    backgroundColor: '#FFF7ED',
    borderColor: '#F97316',
  },
  filterChipActiveImageReady: {
    backgroundColor: '#EFF6FF',
    borderColor: '#3B82F6',
  },
  filterChipActiveEmptyProject: {
    backgroundColor: '#F5F5F4',
    borderColor: '#78716C',
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#78716C',
  },
  filterChipTextActive: {
    fontWeight: '700',
    color: '#854D0E',
  },
  filterChipTextActiveCompleted: {
    fontWeight: '700',
    color: '#047857',
  },
  filterChipTextActivePreview: {
    fontWeight: '700',
    color: '#C2410C',
  },
  filterChipTextActiveImageReady: {
    fontWeight: '700',
    color: '#1D4ED8',
  },
  filterChipTextActiveEmptyProject: {
    fontWeight: '700',
    color: '#292524',
  },

  /* List & Cards */
  listContent: {
    paddingHorizontal: 20,
    paddingTop: 14,
    gap: 12,
  },
  artCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: '#ECE6DC',
    ...Platform.select({
      ios: {
        shadowColor: '#1C1917',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 6,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  thumbnailRing: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#F5ECCF',
    borderWidth: 1.5,
    borderColor: '#E2D3A8',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  thumbnailImage: {
    width: '100%',
    height: '100%',
    borderRadius: 26,
  },
  thumbnailPlaceholder: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FAF7F2',
  },
  statusDotBadge: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  statusDotCompleted: {
    backgroundColor: '#10B981',
  },
  statusDotPreview: {
    backgroundColor: '#EA580C',
  },
  statusDotImageReady: {
    backgroundColor: '#2563EB',
  },
  statusDotEmptyProject: {
    backgroundColor: '#78716C',
  },

  cardContent: {
    flex: 1,
    marginLeft: 14,
    marginRight: 8,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1C1917',
    marginBottom: 4,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  completedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    alignSelf: 'flex-start',
  },
  completedBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#047857',
  },
  previewBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFF7ED',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#FED7AA',
    alignSelf: 'flex-start',
  },
  previewBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#C2410C',
  },
  imageReadyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignSelf: 'flex-start',
  },
  imageReadyBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  emptyProjectBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F5F5F4',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E7E5E4',
    alignSelf: 'flex-start',
  },
  emptyProjectBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#57534E',
  },
  dateText: {
    fontSize: 11,
    color: '#A8A29E',
  },

  actionColumn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  deleteBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#FEE2E2',
  },
  chevronWrapper: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#FAF7F2',
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* Confirmation Modal */
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    position: 'relative',
    borderWidth: 1,
    borderColor: '#ECE6DC',
  },
  modalCloseBtn: {
    position: 'absolute',
    top: 16,
    right: 16,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F5F5F4',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  modalIconRing: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    borderWidth: 2,
    borderColor: '#FECACA',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1C1917',
    marginBottom: 6,
    textAlign: 'center',
  },
  modalSubtitle: {
    fontSize: 13,
    color: '#78716C',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 14,
  },
  modalArtNameBold: {
    fontWeight: '700',
    color: '#1C1917',
  },
  modalNoticeBox: {
    width: '100%',
    backgroundColor: '#FFFBEB',
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: '#FDE68A',
    marginBottom: 14,
  },
  modalNoticeText: {
    fontSize: 11.5,
    color: '#92400E',
    lineHeight: 16,
    textAlign: 'center',
  },
  modalErrorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF2F2',
    padding: 8,
    borderRadius: 8,
    marginBottom: 12,
    width: '100%',
  },
  modalErrorText: {
    fontSize: 12,
    color: '#DC2626',
    flex: 1,
  },
  modalActionsRow: {
    flexDirection: 'row',
    width: '100%',
    gap: 10,
    marginTop: 6,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#F5F5F4',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E7E5E4',
  },
  modalCancelText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#44403C',
  },
  modalConfirmDeleteBtn: {
    flex: 1.2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#DC2626',
  },
  modalConfirmDeleteText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  modalBtnDisabled: {
    opacity: 0.65,
  },

  /* Empty State */
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    paddingHorizontal: 30,
  },
  emptyIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#F5ECCF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2D3A8',
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1C1917',
    marginBottom: 6,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: 13,
    color: '#78716C',
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 20,
  },
  emptyActionBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 12,
  },
  emptyActionText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  /* Center Loading / Error */
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 30,
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
    color: '#78716C',
    fontWeight: '500',
  },
  errorTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1C1917',
  },
  errorSubtitle: {
    fontSize: 12,
    color: '#78716C',
    textAlign: 'center',
  },
  retryBtn: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#ECE6DC',
    marginTop: 6,
  },
  retryBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1C1917',
  },
});
