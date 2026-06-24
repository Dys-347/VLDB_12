import React, { useState, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { AnimatePresence } from 'framer-motion';
import Layout from '@/components/Layout';
import { FilterPanel } from './FilterPanel';
import { ThumbnailGrid } from './ThumbnailGrid';
import { PhotoViewer } from './PhotoViewer';
import { MOCK_MEDIA } from './mockData';
import type { FilterState, MediaItem } from './types';
import type { UserPermission } from '../../core/permission';
import { listBusinessMedia, type BusinessMedia } from '@/api/business';

interface MediaLibraryProps {
  permission: UserPermission;
}

const projectScope: Record<string, { province: string; city: string; sectionId: string }> = {
  mayangbei: { province: '湖北', city: '黄冈', sectionId: 'section1' },
  wuhuang: { province: '湖北', city: '武汉', sectionId: 'section2' },
  edong: { province: '湖北', city: '鄂州', sectionId: 'section1' },
  jingyi: { province: '湖北', city: '荆州', sectionId: 'section3' },
};

const businessMediaToItem = (item: BusinessMedia): MediaItem => {
  const type = item.mediaType === 'VIDEO' ? 'video' : item.mediaType === 'PANORAMA' ? 'panorama' : 'photo';
  const color = type === 'video' ? '3b82f6' : type === 'panorama' ? '8b5cf6' : '10b981';
  const label = encodeURIComponent(item.taskName || item.projectName || '巡检数据');
  const scope = projectScope[item.projectId] ?? { province: '湖北', city: '武汉', sectionId: 'section1' };

  return {
    id: item.mediaId,
    url: `https://placehold.co/800x600/${color}/ffffff?text=${label}`,
    thumbnail: `https://placehold.co/400x300/${color}/ffffff?text=${label}`,
    type,
    pileNumber: item.location,
    timestamp: new Date(item.createdAt).toISOString(),
    eventType: item.annotated ? 'annotated' : 'raw',
    aiAnalysis: item.aiSummary,
    tags: [item.taskName, item.aiSummary].filter(Boolean),
    province: scope.province,
    city: scope.city,
    project: item.projectName,
    projectId: item.projectId,
    sectionId: scope.sectionId,
  };
};

export const MediaLibrary: React.FC<MediaLibraryProps> = ({ permission }) => {
  const [searchParams] = useSearchParams();
  const [backendItems, setBackendItems] = useState<MediaItem[]>([]);
  const [dataSource, setDataSource] = useState<'backend' | 'fallback'>('fallback');
  const [filters, setFilters] = useState<FilterState>({
    province: 'all',
    city: 'all',
    project: 'all',
    month: 'all',
    section: 'all',
    eventType: 'all',
    mediaType: 'all',
    search: '',
  });
  React.useEffect(() => {
    const projectId = searchParams.get('projectId');
    const eventType = searchParams.get('eventType');
    if (!projectId && !eventType) return;
    setFilters((current) => ({
      ...current,
      project: projectId || current.project,
      eventType: eventType || current.eventType,
    }));
  }, [searchParams]);

  const [selectedItem, setSelectedItem] = useState<MediaItem | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    listBusinessMedia()
      .then((result) => {
        if (cancelled) return;
        const items = result.data.map(businessMediaToItem);
        setBackendItems(items);
        setDataSource(items.length > 0 ? 'backend' : 'fallback');
      })
      .catch(() => {
        if (cancelled) return;
        setBackendItems([]);
        setDataSource('fallback');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const sourceItems = backendItems.length > 0 ? backendItems : MOCK_MEDIA;

  const permittedItems = useMemo(() => {
    // 集团级：查看全部
    if (permission.level === 1) return sourceItems;

    // 项目级 / 标段级：按项目、标段过滤；标段级可继续叠加点位白名单。
    if (permission.level === 2 || permission.level === 3) {
      return sourceItems.filter((item) => {
        const projectAllowed = !permission.accessibleProjects?.length || permission.accessibleProjects.includes(item.projectId || '');
        const sectionAllowed = !permission.accessibleSections.length || permission.accessibleSections.includes(item.sectionId || '');
        const pileAllowed = permission.scopeLevel !== 'SECTION' || !permission.accessiblePiles?.length || !item.pileId || permission.accessiblePiles.includes(item.pileId);
        return projectAllowed && sectionAllowed && pileAllowed;
      });
    }

    return sourceItems;
  }, [permission, sourceItems]);

  const filteredItems = useMemo(() => {
    return permittedItems.filter((item) => {
      if (filters.province !== 'all' && item.province !== filters.province) return false;
      if (filters.city !== 'all' && item.city !== filters.city) return false;
      if (filters.project !== 'all' && item.projectId !== filters.project) return false;
      if (filters.month !== 'all' && !item.timestamp.startsWith(filters.month)) return false;
      if (filters.section !== 'all' && item.sectionId !== filters.section) return false;
      if (filters.eventType !== 'all' && item.eventType !== filters.eventType) return false;
      if (filters.mediaType !== 'all' && item.type !== filters.mediaType) return false;
      if (filters.search) {
        const searchLower = filters.search.toLowerCase();
        const matchPile = item.pileNumber.toLowerCase().includes(searchLower);
        const matchTags = item.tags?.some((tag) => tag.toLowerCase().includes(searchLower));
        if (!matchPile && !matchTags) return false;
      }
      return true;
    });
  }, [filters, permittedItems]);

  const currentIndex = useMemo(() => {
    if (!selectedItem) return -1;
    return filteredItems.findIndex((item) => item.id === selectedItem.id);
  }, [selectedItem, filteredItems]);

  const handlePrev = () => {
    if (currentIndex <= 0) return;
    setSelectedItem(filteredItems[currentIndex - 1]);
  };

  const handleNext = () => {
    if (currentIndex >= filteredItems.length - 1) return;
    setSelectedItem(filteredItems[currentIndex + 1]);
  };

  return (
    <Layout>
      <div className="h-[calc(100dvh-44px)] flex bg-bg-primary text-text-primary overflow-hidden">
      <FilterPanel filters={filters} onChange={setFilters} resultCount={filteredItems.length} items={sourceItems} />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <div className="h-11 px-3 border-b border-border-default flex items-center justify-between bg-bg-secondary/95">
          <div>
            <h1 className="text-[11px] font-semibold text-text-primary">媒体库</h1>
            <p className="text-[10px] text-text-muted">历史巡检照片、视频与全景记录</p>
          </div>
          <div className="flex items-center gap-3 text-[10px] text-text-secondary">
            <span>📷 照片 {filteredItems.filter((i) => i.type === 'photo').length}</span>
            <span>🎬 视频 {filteredItems.filter((i) => i.type === 'video').length}</span>
            <span>🌐 全景 {filteredItems.filter((i) => i.type === 'panorama').length}</span>
          </div>
        </div>

        <ThumbnailGrid
          items={filteredItems}
          selectedId={selectedItem?.id || null}
          onSelect={setSelectedItem}
        />
      </div>

      <AnimatePresence>
        {selectedItem && (
          <PhotoViewer
            item={selectedItem}
            onClose={() => setSelectedItem(null)}
            onPrev={handlePrev}
            onNext={handleNext}
          />
        )}
      </AnimatePresence>
      </div>
    </Layout>
  );
};


