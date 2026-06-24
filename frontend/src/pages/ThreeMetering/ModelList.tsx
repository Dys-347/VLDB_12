import React from 'react';
import { Eye, EyeOff, Box, Layers } from 'lucide-react';
import type { SurveyModel } from './types';

interface ModelListProps {
  models: SurveyModel[];
  onToggle: (id: string) => void;
  selectedSection: string;
  onSectionChange: (id: string) => void;
  sections: { id: string; name: string }[];
}

export const ModelList: React.FC<ModelListProps> = ({
  models,
  onToggle,
  selectedSection,
  onSectionChange,
  sections,
}) => {
  const visibleModels = models.filter((model) => model.sectionId === selectedSection);

  return (
    <div className="w-72 h-full bg-bg-panel border-r border-border-default flex flex-col">
      <div className="p-3 border-b border-border-default">
        <div className="flex items-center gap-2 mb-1">
          <Layers className="w-4 h-4 text-teal-primary" />
          <h2 className="font-bold text-text-primary">模型库</h2>
        </div>
        <p className="text-[10px] text-text-muted">设计模型与实测点云对比</p>
      </div>

      <div className="p-3 border-b border-border-default">
        <label className="text-[10px] text-text-muted uppercase tracking-wider mb-2 block">标段选择</label>
        <select
          value={selectedSection}
          onChange={(e) => onSectionChange(e.target.value)}
          className="w-full px-3 py-2 bg-bg-surface border border-border-default/70 rounded-lg text-[11px] text-text-primary focus:outline-none focus:border-teal-primary/50"
        >
          {sections.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        <div className="text-[10px] text-text-muted uppercase tracking-wider mb-2">模型列表</div>
        {visibleModels.map((model) => (
          <div
            key={model.id}
            className="p-3 bg-bg-surface/50 rounded-lg border border-border-default/70 flex items-center gap-3"
          >
            <div
              className="w-10 h-10 rounded-lg flex items-center justify-center"
              style={{ backgroundColor: `${model.color}20` }}
            >
              <Box className="w-5 h-5" style={{ color: model.color }} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[11px] text-text-primary truncate">{model.name}</div>
              <div className="text-[10px] text-text-muted truncate">{model.projectName}</div>
              <div className="text-[10px] text-text-muted">{model.date} · {model.measures.join(' / ')}</div>
            </div>
            <button
              onClick={() => onToggle(model.id)}
              className={`p-1.5 rounded transition-colors ${
                model.visible ? 'text-teal-primary hover:bg-teal-primary/10' : 'text-text-muted/60 hover:text-text-secondary'
              }`}
            >
              {model.visible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            </button>
          </div>
        ))}
        {visibleModels.length === 0 && (
          <div className="rounded-lg border border-border-default bg-bg-surface/40 p-4 text-center text-[11px] text-text-muted">
            当前标段暂无模型
          </div>
        )}
      </div>

      <div className="p-3 border-t border-border-default">
        <div className="text-[10px] text-text-muted uppercase tracking-wider mb-2">时间轴对比</div>
        <div className="relative h-2 bg-bg-surface rounded-full">
          <div className="absolute left-0 top-0 h-full w-3/4 bg-gradient-to-r from-text-muted to-teal-primary rounded-full" />
          <div className="absolute left-1/4 top-1/2 -translate-y-1/2 w-3 h-3 bg-cyan-info rounded-full border-2 border-bg-primary" />
          <div className="absolute left-3/4 top-1/2 -translate-y-1/2 w-3 h-3 bg-teal-primary rounded-full border-2 border-bg-primary" />
        </div>
        <div className="flex justify-between text-[10px] text-text-muted mt-1">
          <span>设计</span>
          <span>实测</span>
        </div>
      </div>
    </div>
  );
};
