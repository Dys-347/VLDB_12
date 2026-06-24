import React from 'react';
import { ArrowDown, ArrowUp, Minus, FileText, Save } from 'lucide-react';
import type { VolumeResult } from './types';

interface VolumePanelProps {
  result: VolumeResult;
}

export const VolumePanel: React.FC<VolumePanelProps> = ({ result }) => {
  const isDeficit = result.status === 'deficit';
  const isExcess = result.status === 'excess';

  return (
    <div className="w-80 h-full bg-bg-panel border-l border-border-default flex flex-col">
      <div className="p-3 border-b border-border-default">
        <h2 className="font-bold text-text-primary">计量结果</h2>
        <p className="text-[10px] text-text-muted mt-0.5">土石方量自动计算</p>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {/* Volume cards */}
        <div className="grid grid-cols-1 gap-3">
          <div className="p-3 bg-bg-surface/50 rounded-lg border border-border-default/70">
            <div className="flex items-center gap-2 text-text-secondary text-[10px] mb-1">
              <ArrowDown className="w-3.5 h-3.5 text-teal-primary" />
              挖方量
            </div>
            <div className="text-2xl font-bold text-text-primary font-hud">
              {result.cutVolume.toLocaleString()}
              <span className="text-[11px] text-text-muted ml-1">m³</span>
            </div>
          </div>

          <div className="p-3 bg-bg-surface/50 rounded-lg border border-border-default/70">
            <div className="flex items-center gap-2 text-text-secondary text-[10px] mb-1">
              <ArrowUp className="w-3.5 h-3.5 text-cyan-info" />
              填方量
            </div>
            <div className="text-2xl font-bold text-text-primary font-hud">
              {result.fillVolume.toLocaleString()}
              <span className="text-[11px] text-text-muted ml-1">m³</span>
            </div>
          </div>

          <div className="p-3 bg-bg-surface/50 rounded-lg border border-border-default/70">
            <div className="flex items-center gap-2 text-text-secondary text-[10px] mb-1">
              <Minus className="w-3.5 h-3.5 text-text-secondary" />
              净方量
            </div>
            <div className="text-2xl font-bold text-text-primary font-hud">
              {result.netVolume.toLocaleString()}
              <span className="text-[11px] text-text-muted ml-1">m³</span>
            </div>
          </div>

          <div className="p-3 bg-bg-surface/50 rounded-lg border border-border-default/70">
            <div className="flex items-center gap-2 text-text-secondary text-[10px] mb-1">
              <Minus className="w-3.5 h-3.5 text-text-secondary" />
              边坡坡比
            </div>
            <div className="text-2xl font-bold text-text-primary font-hud">
              {result.slopeRatio}
            </div>
          </div>
        </div>

        {/* Difference alert */}
        <div
          className={`p-3 rounded-lg border ${
            isDeficit
              ? 'bg-red-danger/10 border-red-danger/30'
              : isExcess
              ? 'bg-teal-primary/10 border-teal-primary/30'
              : 'bg-bg-surface/50 border-border-default/70'
          }`}
        >
          <div className="text-[10px] text-text-secondary mb-1">与设计差异</div>
          <div
            className={`text-2xl font-bold font-hud ${
              isDeficit ? 'text-red-danger' : isExcess ? 'text-teal-primary' : 'text-text-primary'
            }`}
          >
            {result.difference > 0 ? '+' : ''}
            {result.difference.toLocaleString()}
            <span className="text-[11px] text-text-muted ml-1">m³</span>
          </div>
          <div
            className={`text-[10px] mt-1 ${
              isDeficit ? 'text-red-danger' : isExcess ? 'text-teal-primary' : 'text-text-muted'
            }`}
          >
            {isDeficit ? '🔴 未达标：实测土方低于设计值，需补充填方' : isExcess ? '🟢 超标：实测土方高于设计值，需核实挖方量' : '⚪ 合格：差异在允许范围内'}
          </div>
          <div className="mt-2 text-[10px] leading-relaxed text-text-muted">
            {result.designSource}
          </div>
        </div>

        {/* Heatmap legend */}
        <div>
          <div className="text-[10px] text-text-muted uppercase tracking-wider mb-2">差异热力图</div>
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded bg-teal-primary/85" />
              <span className="text-[10px] text-text-secondary">超标区域 (+30cm以上)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded bg-text-muted/30" />
              <span className="text-[10px] text-text-secondary">合格区域 (±30cm内)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 rounded bg-red-danger/85" />
              <span className="text-[10px] text-text-secondary">未达标区域 (-30cm以下)</span>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="pt-4 border-t border-border-default space-y-2">
          <button className="w-full py-2.5 bg-teal-primary hover:bg-teal-primary/80 text-text-primary rounded-lg text-[11px] font-medium transition-colors flex items-center justify-center gap-2">
            <FileText className="w-4 h-4" />
            生成测量报告
          </button>
          <button className="w-full py-2.5 bg-bg-surface hover:bg-bg-surface text-text-secondary rounded-lg text-[11px] transition-colors flex items-center justify-center gap-2">
            <Save className="w-4 h-4" />
            导出剖面分析图
          </button>
        </div>
      </div>
    </div>
  );
};
