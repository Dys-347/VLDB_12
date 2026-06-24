import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Eye, Grid3X3, Box, RotateCw, Plane, Route, Ruler, FileText } from 'lucide-react';
import Layout from '@/components/Layout';
import { ModelList } from './ModelList';
import { Canvas3DViewer } from './Canvas3DViewer';
import { VolumePanel } from './VolumePanel';
import { MOCK_MODELS, MOCK_RESULT, MOCK_SECTIONS, generateHeatmapData } from './mockData';
import type { SurveyModel } from './types';
import { listBusinessProjects, type BusinessProject } from '@/api/business';

export const ThreeMetering: React.FC = () => {
  const [searchParams] = useSearchParams();
  const [models, setModels] = useState<SurveyModel[]>(MOCK_MODELS);
  const [selectedSection, setSelectedSection] = useState(MOCK_SECTIONS[0].id);
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [autoRotate, setAutoRotate] = useState(true);
  const [businessProjects, setBusinessProjects] = useState<BusinessProject[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState('all');
  const heatmapData = generateHeatmapData();
  const sectionModels = models.filter((m) => m.sectionId === selectedSection);
  const selectedProject = businessProjects.find((project) => project.projectId === selectedProjectId) ?? null;

  const designVisible = sectionModels.find((m) => m.type === 'design')?.visible ?? true;
  const surveyedVisible = sectionModels.some((m) => m.type === 'surveyed' && m.visible);

  const handleToggleModel = (id: string) => {
    setModels((prev) =>
      prev.map((m) => (m.id === id ? { ...m, visible: !m.visible } : m))
    );
  };

  useEffect(() => {
    let cancelled = false;
    listBusinessProjects()
      .then((result) => {
        if (cancelled) return;
        setBusinessProjects(result.data);
      })
      .catch(() => {
        if (cancelled) return;
        setBusinessProjects([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const projectId = searchParams.get('projectId');
    if (projectId) {
      setSelectedProjectId(projectId);
    }
  }, [searchParams]);

  return (
    <Layout>
      <div className="h-[calc(100dvh-44px)] flex bg-bg-primary text-text-primary overflow-hidden">
      <div className="w-72 shrink-0 border-r border-border-default bg-bg-panel p-3">
        <div className="mb-3">
          <div className="text-[10px] text-text-muted">DJI 航测规划</div>
          <h2 className="mt-1 text-sm font-semibold text-text-primary">DJI采集/建模，平台归档分析</h2>
        </div>

        <div className="space-y-2">
          <div className="rounded-lg border border-border-default bg-bg-surface/55 p-3">
            <div className="mb-2 flex items-center gap-2 text-xs font-medium text-text-primary">
              <Ruler className="h-4 w-4 text-teal-primary" />
              测量范围
            </div>
            <div className="space-y-1.5 text-[11px] text-text-secondary">
              <select
                value={selectedProjectId}
                onChange={(event) => setSelectedProjectId(event.target.value)}
                className="mb-1 h-8 w-full rounded-md border border-border-default bg-bg-panel px-2 text-[11px] text-text-primary focus:border-teal-primary focus:outline-none"
              >
                <option value="all">全部项目</option>
                {businessProjects.map((project) => (
                  <option key={project.projectId} value={project.projectId}>
                    {project.province} / {project.city} / {project.name}
                  </option>
                ))}
              </select>
              <div>项目：{selectedProject?.name ?? '武黄高速改扩建工程'}</div>
              <div>标段：{MOCK_SECTIONS.find((s) => s.id === selectedSection)?.name}</div>
              {selectedProject && <div>桩号：{selectedProject.mileage}</div>}
              <div>目标：土方量、坡比、断面差异</div>
            </div>
          </div>

          <div className="rounded-lg border border-border-default bg-bg-surface/55 p-3">
            <div className="mb-2 flex items-center gap-2 text-xs font-medium text-text-primary">
              <Route className="h-4 w-4 text-teal-primary" />
              测量规划
            </div>
            {['选择项目/标段/桩号', '圈定测区与测量目标', '生成 DJI 航测航线', '执行采集并回传成果', '三维模型计量与报告归档'].map((step, index) => (
              <div key={step} className="mb-1.5 flex items-center gap-2 text-[11px] text-text-secondary last:mb-0">
                <span className={`flex h-4 w-4 items-center justify-center rounded-full text-[9px] ${index < 2 ? 'bg-teal-primary/20 text-teal-primary' : 'bg-bg-panel text-text-muted'}`}>
                  {index + 1}
                </span>
                {step}
              </div>
            ))}
          </div>

          <div className="rounded-lg border border-border-default bg-bg-surface/55 p-3">
            <div className="mb-2 flex items-center gap-2 text-xs font-medium text-text-primary">
              <Plane className="h-4 w-4 text-cyan-info" />
              DJI 采集配置
            </div>
            <div className="grid grid-cols-2 gap-2 text-[10px] text-text-secondary">
              <div className="rounded-md border border-border-default bg-bg-panel px-2 py-1.5">无人机：Matrice 4D</div>
              <div className="rounded-md border border-border-default bg-bg-panel px-2 py-1.5">航高：80m</div>
              <div className="rounded-md border border-border-default bg-bg-panel px-2 py-1.5">旁向重叠：75%</div>
              <div className="rounded-md border border-border-default bg-bg-panel px-2 py-1.5">航向重叠：80%</div>
            </div>
          </div>

          <div className="rounded-lg border border-border-default bg-bg-surface/55 p-3">
            <div className="mb-2 flex items-center gap-2 text-xs font-medium text-text-primary">
              <Route className="h-4 w-4 text-amber-alert" />
              DJI 测量链路
            </div>
            {['规划测区', '生成DJI航线', '机场执行采集', 'DJI Terra/智图建模', '成果回传并归档'].map((step, index) => (
              <div key={step} className="mb-1.5 flex items-center gap-2 text-[11px] text-text-secondary last:mb-0">
                <span className={`flex h-4 w-4 items-center justify-center rounded-full text-[9px] ${index < 2 ? 'bg-teal-primary/20 text-teal-primary' : 'bg-bg-panel text-text-muted'}`}>
                  {index + 1}
                </span>
                {step}
              </div>
            ))}
          </div>

          <button className="flex h-9 w-full items-center justify-between rounded-md border border-teal-primary/30 bg-teal-primary/10 px-3 text-xs font-medium text-teal-primary hover:bg-teal-primary/15">
            新建 DJI 测量任务
            <FileText className="h-4 w-4" />
          </button>
          <button className="flex h-9 w-full items-center justify-between rounded-md border border-border-default bg-bg-surface px-3 text-xs font-medium text-text-primary hover:bg-bg-hover">
            生成 DJI 航测航线
            <Route className="h-4 w-4" />
          </button>
        </div>
      </div>

      <ModelList
        models={models}
        onToggle={handleToggleModel}
        selectedSection={selectedSection}
        onSectionChange={setSelectedSection}
        sections={MOCK_SECTIONS}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Toolbar */}
        <div className="h-11 px-3 border-b border-border-default flex items-center justify-between bg-bg-secondary/95">
          <div className="flex items-center gap-2">
            <span className="text-2xl">🧊</span>
            <h1 className="text-[11px] font-bold text-text-primary">
              DJI 建模成果 · {MOCK_SECTIONS.find((s) => s.id === selectedSection)?.name}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowHeatmap(!showHeatmap)}
              className={`px-3 py-1.5 rounded-lg text-[10px] font-medium transition-colors flex items-center gap-1.5 border ${
                showHeatmap
                  ? 'bg-teal-primary/10 text-teal-primary border-teal-primary/30'
                  : 'bg-bg-surface text-text-secondary border-border-default/70'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              差异热力图
            </button>
            <button
              onClick={() => setShowGrid(!showGrid)}
              className={`px-3 py-1.5 rounded-lg text-[10px] font-medium transition-colors flex items-center gap-1.5 border ${
                showGrid
                  ? 'bg-cyan-info/10 text-cyan-info border-cyan-info/30'
                  : 'bg-bg-surface text-text-secondary border-border-default/70'
              }`}
            >
              <Grid3X3 className="w-3.5 h-3.5" />
              网格
            </button>
            <button
              onClick={() => setAutoRotate(!autoRotate)}
              className={`px-3 py-1.5 rounded-lg text-[10px] font-medium transition-colors flex items-center gap-1.5 border ${
                autoRotate
                  ? 'bg-cyan-info/10 text-cyan-info border-cyan-info/30'
                  : 'bg-bg-surface text-text-secondary border-border-default/70'
              }`}
            >
              <RotateCw className={`w-3.5 h-3.5 ${autoRotate ? 'animate-spin' : ''}`} />
              自动旋转
            </button>
          </div>
        </div>

        {/* 3D Canvas */}
        <div className="flex-1 relative overflow-hidden p-3">
          <div className="w-full h-full rounded-lg overflow-hidden border border-border-default bg-bg-primary">
            <Canvas3DViewer
              heatmapData={heatmapData}
              showHeatmap={showHeatmap}
              showGrid={showGrid}
              showDesign={designVisible}
              showSurveyed={surveyedVisible}
              autoRotate={autoRotate}
            />
          </div>

          {/* Floating instruction */}
          <div className="absolute bottom-6 left-6 bg-bg-panel/90 backdrop-blur px-3 py-2 rounded-lg border border-border-default/70 text-[10px] text-text-secondary">
            DJI Terra/智图成果预览 · 拖拽旋转视图 · 滚轮缩放
          </div>

          {/* Mini legend */}
          <div className="absolute top-6 right-6 bg-bg-panel/90 backdrop-blur px-3 py-2 rounded-lg border border-border-default/70">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <Box className="w-3 h-3 text-text-secondary" />
                <span className="text-[10px] text-text-secondary">设计模型</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-cyan-info" />
                <span className="text-[10px] text-text-secondary">实测点云</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <VolumePanel result={MOCK_RESULT} />
      </div>
    </Layout>
  );
};
