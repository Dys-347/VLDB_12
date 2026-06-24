import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  X,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Eye,
  BrainCircuit,
  Tag,
  MapPin,
  Clock,
  Play,
  Pause,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { MediaItem } from './types';
import { EVENT_TYPES } from './mockData';

interface PhotoViewerProps {
  item: MediaItem;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
}

export const PhotoViewer: React.FC<PhotoViewerProps> = ({ item, onClose, onPrev, onNext }) => {
  const [showYolo, setShowYolo] = useState(true);
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeTab, setActiveTab] = useState<'yolo' | 'analysis' | 'info'>('yolo');
  const [scale, setScale] = useState(1);
  const imageRef = useRef<HTMLDivElement>(null);

  // Visual recognition playback animation
  useEffect(() => {
    if (!isPlaying || !item.detections) return;
    const timer = setTimeout(() => setIsPlaying(false), 2000);
    return () => clearTimeout(timer);
  }, [isPlaying, item]);

  const eventConfig = EVENT_TYPES.find((e) => e.id === item.eventType);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') onPrev();
      if (e.key === 'ArrowRight') onNext();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, onPrev, onNext]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 bg-bg-primary/95 backdrop-blur-sm flex"
      onClick={onClose}
    >
      {/* Main Image Area */}
      <div className="flex-1 flex flex-col" onClick={(e) => e.stopPropagation()}>
        {/* Top toolbar */}
        <div className="h-14 px-3 flex items-center justify-between border-b border-border-default bg-bg-panel/80">
          <div className="flex items-center gap-3">
            <span className="font-hud text-[11px] font-semibold text-text-primary">{item.pileNumber}</span>
            <span
              className="px-2 py-0.5 rounded-full text-[10px] font-medium border"
              style={{
                backgroundColor: `${eventConfig?.color}20`,
                borderColor: `${eventConfig?.color}40`,
                color: eventConfig?.color,
              }}
            >
              {eventConfig?.name}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {item.detections && (
              <button
                onClick={() => setShowYolo(!showYolo)}
                className={`px-3 py-1.5 rounded-lg text-[10px] font-medium transition-colors flex items-center gap-1.5 ${
                  showYolo
                    ? 'bg-teal-primary/10 text-teal-primary border border-teal-primary/30'
                    : 'bg-bg-surface text-text-secondary border border-border-default/70'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                识别框{showYolo ? '开' : '关'}
              </button>
            )}
            <button
              onClick={() => setScale((s) => Math.max(0.5, s - 0.25))}
              className="p-2 hover:bg-bg-surface rounded-lg text-text-secondary"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <span className="text-[10px] text-text-muted w-12 text-center">{Math.round(scale * 100)}%</span>
            <button
              onClick={() => setScale((s) => Math.min(3, s + 0.25))}
              className="p-2 hover:bg-bg-surface rounded-lg text-text-secondary"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
            <button onClick={onClose} className="p-2 hover:bg-bg-surface rounded-lg text-text-secondary ml-2">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Image with visual recognition overlay */}
        <div className="flex-1 relative overflow-hidden bg-bg-primary flex items-center justify-center p-3">
          <div
            ref={imageRef}
            className="relative transition-transform duration-300"
            style={{ transform: `scale(${scale})` }}
          >
            <img
              src={item.url}
              alt={item.pileNumber}
              className="max-h-[calc(100vh-180px)] max-w-full object-contain rounded-lg shadow-2xl"
            />

            {/* Visual recognition overlay */}
            <AnimatePresence>
              {showYolo && item.detections && (
                <svg className="absolute inset-0 w-full h-full pointer-events-none overflow-visible">
                  {item.detections.map((det, i) => (
                    <motion.g
                      key={i}
                      initial={{ opacity: 0, scale: 0.9 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: isPlaying ? i * 0.2 : 0, duration: 0.3 }}
                    >
                      <rect
                        x={`${(det.x / 400) * 100}%`}
                        y={`${(det.y / 300) * 100}%`}
                        width={`${(det.w / 400) * 100}%`}
                        height={`${(det.h / 300) * 100}%`}
                        fill="none"
                        stroke={det.color}
                        strokeWidth="2"
                        rx="2"
                      />
                      {/* Corner markers */}
                      {[
                        [0, 0, 8, 0],
                        [0, 0, 0, 8],
                        [det.w, 0, -8, 0],
                        [det.w, 0, 0, 8],
                        [0, det.h, 8, 0],
                        [0, det.h, 0, -8],
                        [det.w, det.h, -8, 0],
                        [det.w, det.h, 0, -8],
                      ].map(([dx, dy, lx, ly], li) => (
                        <line
                          key={li}
                          x1={`${((det.x + dx) / 400) * 100}%`}
                          y1={`${((det.y + dy) / 300) * 100}%`}
                          x2={`${((det.x + dx + lx) / 400) * 100}%`}
                          y2={`${((det.y + dy + ly) / 300) * 100}%`}
                          stroke={det.color}
                          strokeWidth="2"
                        />
                      ))}
                      {/* Label */}
                      <rect
                        x={`${(det.x / 400) * 100}%`}
                        y={`${((det.y - 24) / 300) * 100}%`}
                        width={`${((det.label.length * 12 + 40) / 400) * 100}%`}
                        height={`${(24 / 300) * 100}%`}
                        fill={det.color}
                        rx="2"
                      />
                      <text
                        x={`${((det.x + 6) / 400) * 100}%`}
                        y={`${((det.y - 7) / 300) * 100}%`}
                        fill="black"
                        fontSize="12"
                        fontWeight="bold"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {det.label} {(det.confidence * 100).toFixed(0)}%
                      </text>
                    </motion.g>
                  ))}
                </svg>
              )}
            </AnimatePresence>
          </div>

          {/* Nav arrows */}
          <button
            onClick={onPrev}
            className="absolute left-4 top-1/2 -translate-y-1/2 p-3 bg-bg-panel/80 hover:bg-bg-surface rounded-full text-text-primary transition-colors"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <button
            onClick={onNext}
            className="absolute right-4 top-1/2 -translate-y-1/2 p-3 bg-bg-panel/80 hover:bg-bg-surface rounded-full text-text-primary transition-colors"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        </div>
      </div>

      {/* Right Sidebar - Info Panel */}
      <div
        className="w-96 bg-bg-panel border-l border-border-default flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Tabs */}
        <div className="flex border-b border-border-default">
          {[
            { id: 'yolo', label: 'AI识别', icon: Eye },
            { id: 'analysis', label: 'AI分析', icon: BrainCircuit },
            { id: 'info', label: '照片信息', icon: Tag },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex-1 px-3 py-2 text-[10px] font-medium transition-colors flex items-center justify-center gap-1.5 ${
                activeTab === tab.id
                  ? 'text-teal-primary bg-teal-primary/10 border-b-2 border-teal-primary'
                  : 'text-text-secondary hover:text-text-primary hover:bg-bg-surface'
              }`}
            >
              <tab.icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div className="flex-1 overflow-y-auto p-3">
          <AnimatePresence mode="wait">
            {activeTab === 'yolo' && (
              <motion.div
                key="yolo"
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                className="space-y-3"
              >
                {item.detections ? (
                  <>
                    <div className="flex items-center justify-between">
                      <h3 className="text-[11px] font-medium text-text-primary">检测对象列表</h3>
                      <button
                        onClick={() => setIsPlaying(!isPlaying)}
                        className="px-3 py-1.5 bg-teal-primary/10 text-teal-primary rounded-lg text-[10px] flex items-center gap-1.5 hover:bg-teal-primary/20 transition-colors"
                      >
                        {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                        {isPlaying ? '回放中' : '回放检测'}
                      </button>
                    </div>
                    <div className="space-y-2">
                      {item.detections.map((det, i) => (
                        <div
                          key={i}
                          className="p-3 bg-bg-surface/50 rounded-lg border border-border-default/70 flex items-center gap-3"
                        >
                          <div
                            className="w-3 h-3 rounded-full"
                            style={{ backgroundColor: det.color }}
                          />
                          <div className="flex-1">
                            <div className="text-[11px] text-text-primary">{det.label}</div>
                            <div className="text-[10px] text-text-muted">
                              置信度: {(det.confidence * 100).toFixed(1)}%
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="text-center py-10">
                    <Eye className="w-10 h-10 text-text-muted mx-auto mb-2" />
                    <p className="text-text-muted text-[11px]">该媒体无AI识别数据</p>
                  </div>
                )}
              </motion.div>
            )}

            {activeTab === 'analysis' && (
              <motion.div
                key="analysis"
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                className="space-y-3"
              >
                <div className="p-3 bg-gradient-to-br from-cyan-info/10 to-teal-primary/5 rounded-lg border border-cyan-info/20">
                  <div className="flex items-center gap-2 mb-2">
                    <BrainCircuit className="w-4 h-4 text-cyan-info" />
                    <span className="text-[11px] font-medium text-cyan-info">大模型分析结论</span>
                  </div>
                  <p className="text-[11px] text-text-secondary leading-relaxed">
                    {item.aiAnalysis || '暂无AI分析结论'}
                  </p>
                </div>

                {item.tags && (
                  <div>
                    <h4 className="text-[10px] font-medium text-text-secondary uppercase tracking-wider mb-2">
                      智能标签
                    </h4>
                    <div className="flex flex-wrap gap-2">
                      {item.tags.map((tag, i) => (
                        <span
                          key={i}
                          className="px-2.5 py-1 bg-bg-surface text-text-secondary rounded-full text-[10px] border border-border-default/70"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </motion.div>
            )}

            {activeTab === 'info' && (
              <motion.div
                key="info"
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                className="space-y-3"
              >
                <InfoRow icon={MapPin} label="项目归属" value={`${item.province} / ${item.city} / ${item.project}`} />
                <InfoRow icon={MapPin} label="桩号" value={item.pileNumber} />
                <InfoRow
                  icon={Clock}
                  label="拍摄时间"
                  value={new Date(item.timestamp).toLocaleString('zh-CN')}
                />
                <InfoRow icon={Maximize2} label="媒体类型" value={item.type === 'photo' ? '照片' : item.type === 'video' ? '视频' : '全景图'} />
                <InfoRow icon={Tag} label="文件ID" value={item.id} />

                <div className="pt-4 border-t border-border-default">
                  <button className="w-full py-2.5 bg-teal-primary hover:bg-teal-primary/80 text-text-primary rounded-lg text-[11px] font-medium transition-colors">
                    生成监理报告
                  </button>
                  <button className="w-full mt-2 py-2.5 bg-bg-surface hover:bg-bg-surface text-text-secondary rounded-lg text-[11px] transition-colors">
                    下载原图
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </motion.div>
  );
};

const InfoRow: React.FC<{ icon: React.ElementType; label: string; value: string }> = ({
  icon: Icon,
  label,
  value,
}) => (
  <div className="flex items-start gap-3">
    <Icon className="w-4 h-4 text-text-muted mt-0.5" />
    <div>
      <div className="text-[10px] text-text-muted">{label}</div>
      <div className="text-[11px] text-text-primary">{value}</div>
    </div>
  </div>
);
