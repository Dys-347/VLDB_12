import React from 'react';
import { motion } from 'framer-motion';
import { Play, Globe, ImageIcon, AlertTriangle, CheckCircle, Search } from 'lucide-react';
import type { MediaItem } from './types';
import { EVENT_TYPES } from './mockData';

interface ThumbnailGridProps {
  items: MediaItem[];
  selectedId: string | null;
  onSelect: (item: MediaItem) => void;
}

const typeIcons = {
  photo: ImageIcon,
  video: Play,
  panorama: Globe,
};

const typeLabels = {
  photo: '照片',
  video: '视频',
  panorama: '全景',
};

export const ThumbnailGrid: React.FC<ThumbnailGridProps> = ({ items, selectedId, onSelect }) => {
  if (items.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center">
          <Search className="w-12 h-12 text-text-muted mx-auto mb-2" />
          <p className="text-text-muted">未找到匹配的媒体文件</p>
          <p className="text-[10px] text-text-muted/60 mt-1">请尝试调整筛选条件</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-3">
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
        {items.map((item, index) => {
          const TypeIcon = typeIcons[item.type];
          const eventConfig = EVENT_TYPES.find((e) => e.id === item.eventType);
          const isSelected = selectedId === item.id;

          return (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.03, duration: 0.3 }}
              onClick={() => onSelect(item)}
              className={`group relative aspect-square rounded-lg overflow-hidden cursor-pointer border-2 transition-all ${
                isSelected
                  ? 'border-teal-primary shadow-lg shadow-teal-primary/20'
                  : 'border-border-default hover:border-border-default/70'
              }`}
            >
              {/* Thumbnail */}
              <img
                src={item.thumbnail}
                alt={item.pileNumber}
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
              />

              {/* Overlay gradient */}
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />

              {/* Type badge */}
              <div className="absolute top-2 left-2 px-2 py-1 bg-bg-primary/60 backdrop-blur-sm rounded-md flex items-center gap-1">
                <TypeIcon className="w-3 h-3 text-text-secondary" />
                <span className="text-[10px] text-text-secondary">{typeLabels[item.type]}</span>
              </div>

              {/* Event badge */}
              <div
                className="absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-medium border"
                style={{
                  backgroundColor: `${eventConfig?.color}20`,
                  borderColor: `${eventConfig?.color}40`,
                  color: eventConfig?.color,
                }}
              >
                {eventConfig?.name}
              </div>

              {/* Bottom info */}
              <div className="absolute bottom-0 left-0 right-0 p-3">
                <div className="flex items-center gap-1.5 mb-1">
                  {item.eventType === 'annotated' && (
                    <AlertTriangle className="w-3 h-3 text-amber-alert" />
                  )}
                  {item.eventType === 'raw' && (
                    <CheckCircle className="w-3 h-3 text-teal-primary" />
                  )}
                  <span className="font-hud text-[11px] font-bold text-text-primary">
                    {item.pileNumber}
                  </span>
                </div>
                <p className="text-[10px] text-text-secondary">
                  {new Date(item.timestamp).toLocaleString('zh-CN', {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </p>
                <p className="mt-0.5 truncate text-[10px] text-text-muted">
                  {item.province}{item.city} · {item.project}
                </p>
              </div>

              {/* Hover overlay with tags */}
              <div className="absolute inset-0 bg-bg-panel/80 backdrop-blur-sm opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center p-3">
                <div className="text-center">
                  <p className="text-[10px] text-teal-primary mb-2">点击查看详情</p>
                  {item.tags && (
                    <div className="flex flex-wrap justify-center gap-1">
                      {item.tags.slice(0, 3).map((tag, i) => (
                        <span
                          key={i}
                          className="px-1.5 py-0.5 bg-bg-surface rounded text-[10px] text-text-secondary"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
};
