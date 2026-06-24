import React from 'react';
import { motion } from 'framer-motion';
import { Search, Calendar, MapPin, Filter, Image } from 'lucide-react';
import type { FilterState, MediaItem } from './types';
import { SECTIONS, MONTHS, EVENT_TYPES, MEDIA_TYPES, MOCK_MEDIA } from './mockData';

interface FilterPanelProps {
  filters: FilterState;
  onChange: (filters: FilterState) => void;
  resultCount: number;
  items?: MediaItem[];
}

export const FilterPanel: React.FC<FilterPanelProps> = ({ filters, onChange, resultCount, items = MOCK_MEDIA }) => {
  const updateFilter = (key: keyof FilterState, value: string) => {
    onChange({ ...filters, [key]: value });
  };
  const provinceOptions = Array.from(new Set(items.map((item) => item.province)));
  const cityOptions = Array.from(
    new Set(
      items
        .filter((item) => filters.province === 'all' || item.province === filters.province)
        .map((item) => item.city)
    )
  );
  const projectOptions = Array.from(
    new Map(
      items
        .filter((item) => filters.province === 'all' || item.province === filters.province)
        .filter((item) => filters.city === 'all' || item.city === filters.city)
        .map((item) => [item.projectId, item.project])
    ).entries()
  );

  const updateProvince = (value: string) => {
    onChange({ ...filters, province: value, city: 'all', project: 'all' });
  };

  const updateCity = (value: string) => {
    onChange({ ...filters, city: value, project: 'all' });
  };

  return (
    <div className="w-64 h-full bg-bg-panel border-r border-border-default flex flex-col">
      <div className="p-3 border-b border-border-default">
        <div className="flex items-center gap-2 mb-1">
          <Filter className="w-4 h-4 text-teal-primary" />
          <h2 className="font-bold text-text-primary">筛选条件</h2>
        </div>
        <p className="text-[10px] text-text-muted">共找到 {resultCount} 个媒体文件</p>
      </div>

      <div className="p-3 border-b border-border-default">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
          <input
            type="text"
            placeholder="搜索桩号、标签..."
            value={filters.search}
            onChange={(e) => updateFilter('search', e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-bg-surface border border-border-default/70 rounded-lg text-[11px] text-text-primary placeholder-text-muted focus:outline-none focus:border-teal-primary/50 transition-colors"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        <div>
          <div className="flex items-center gap-2 mb-2 text-text-secondary">
            <MapPin className="w-3.5 h-3.5 text-text-muted" />
            <span className="text-[10px] font-medium uppercase tracking-wider">项目层级</span>
          </div>
          <div className="space-y-1.5">
            <select
              value={filters.province}
              onChange={(e) => updateProvince(e.target.value)}
              className="w-full rounded-md border border-border-default bg-bg-surface px-2 py-1.5 text-[11px] text-text-primary focus:border-teal-primary focus:outline-none"
            >
              <option value="all">全部省份</option>
              {provinceOptions.map((province) => (
                <option key={province} value={province}>{province}</option>
              ))}
            </select>
            <select
              value={filters.city}
              onChange={(e) => updateCity(e.target.value)}
              className="w-full rounded-md border border-border-default bg-bg-surface px-2 py-1.5 text-[11px] text-text-primary focus:border-teal-primary focus:outline-none"
            >
              <option value="all">全部城市</option>
              {cityOptions.map((city) => (
                <option key={city} value={city}>{city}</option>
              ))}
            </select>
            <select
              value={filters.project}
              onChange={(e) => updateFilter('project', e.target.value)}
              className="w-full rounded-md border border-border-default bg-bg-surface px-2 py-1.5 text-[11px] text-text-primary focus:border-teal-primary focus:outline-none"
            >
              <option value="all">全部项目</option>
              {projectOptions.map(([projectId, project]) => (
                <option key={projectId} value={projectId}>{project}</option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <div className="flex items-center gap-2 mb-2 text-text-secondary">
            <Calendar className="w-3.5 h-3.5 text-text-muted" />
            <span className="text-[10px] font-medium uppercase tracking-wider">时间范围</span>
          </div>
          <div className="space-y-1">
            {MONTHS.map((month) => (
              <button
                key={month.id}
                onClick={() => updateFilter('month', month.id)}
                className={`w-full px-3 py-1.5 rounded-md text-left text-[11px] transition-all ${
                  filters.month === month.id
                    ? 'bg-teal-primary/10 text-teal-primary border border-teal-primary/30'
                    : 'text-text-secondary hover:bg-bg-surface hover:text-text-primary'
                }`}
              >
                {month.name}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="flex items-center gap-2 mb-2 text-text-secondary">
            <MapPin className="w-3.5 h-3.5 text-text-muted" />
            <span className="text-[10px] font-medium uppercase tracking-wider">标段范围</span>
          </div>
          <div className="space-y-1">
            {SECTIONS.map((section) => (
              <button
                key={section.id}
                onClick={() => updateFilter('section', section.id)}
                className={`w-full px-3 py-1.5 rounded-md text-left text-[11px] transition-all ${
                  filters.section === section.id
                    ? 'bg-teal-primary/10 text-teal-primary border border-teal-primary/30'
                    : 'text-text-secondary hover:bg-bg-surface hover:text-text-primary'
                }`}
              >
                {section.name}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="flex items-center gap-2 mb-2 text-text-secondary">
            <Filter className="w-3.5 h-3.5 text-text-muted" />
            <span className="text-[10px] font-medium uppercase tracking-wider">事件类型</span>
          </div>
          <div className="space-y-1">
            {EVENT_TYPES.map((type) => (
              <button
                key={type.id}
                onClick={() => updateFilter('eventType', type.id)}
                className={`w-full px-3 py-1.5 rounded-md text-left text-[11px] transition-all flex items-center gap-2 ${
                  filters.eventType === type.id
                    ? 'bg-bg-surface text-text-primary border border-border-default/70'
                    : 'text-text-secondary hover:bg-bg-surface hover:text-text-primary'
                }`}
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: type.color }} />
                {type.name}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="flex items-center gap-2 mb-2 text-text-secondary">
            <Image className="w-3.5 h-3.5 text-text-muted" />
            <span className="text-[10px] font-medium uppercase tracking-wider">媒体类型</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {MEDIA_TYPES.map((type) => (
              <button
                key={type.id}
                onClick={() => updateFilter('mediaType', type.id)}
                className={`px-2 py-1.5 rounded-md text-[10px] transition-all text-center ${
                  filters.mediaType === type.id
                    ? 'bg-teal-primary/10 text-teal-primary border border-teal-primary/30'
                    : 'text-text-secondary hover:bg-bg-surface hover:text-text-primary bg-bg-surface/30'
                }`}
              >
                <span className="mr-1">{type.icon}</span>
                {type.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="p-3 border-t border-border-default">
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => onChange({ province: 'all', city: 'all', project: 'all', month: 'all', section: 'all', eventType: 'all', mediaType: 'all', search: '' })}
          className="w-full py-2 text-[10px] text-text-secondary hover:text-text-primary bg-bg-surface hover:bg-bg-surface rounded-lg transition-colors"
        >
          重置筛选条件
        </motion.button>
      </div>
    </div>
  );
};
