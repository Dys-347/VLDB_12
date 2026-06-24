import type { SurveyModel, VolumeResult, HeatmapPoint } from './types';

export const MOCK_MODELS: SurveyModel[] = [
  {
    id: 'm1',
    name: '设计模型（白模）',
    type: 'design',
    projectName: '武黄高速改扩建工程',
    sectionId: 's1',
    sectionName: 'K15+000 ~ K18+000 路基段',
    date: '2024-12-01',
    color: '#A0AEC0',
    visible: true,
    measures: ['设计方量', '设计坡比'],
  },
  {
    id: 'm2',
    name: '2025-01 实测点云',
    type: 'surveyed',
    projectName: '武黄高速改扩建工程',
    sectionId: 's1',
    sectionName: 'K15+000 ~ K18+000 路基段',
    date: '2025-01-15',
    color: '#00D4FF',
    visible: false,
    measures: ['方量', '坡比', '断面'],
  },
  {
    id: 'm3',
    name: '2025-02 实测点云',
    type: 'surveyed',
    projectName: '武黄高速改扩建工程',
    sectionId: 's1',
    sectionName: 'K15+000 ~ K18+000 路基段',
    date: '2025-02-20',
    color: '#00D4FF',
    visible: false,
    measures: ['方量', '坡比', '断面'],
  },
  {
    id: 'm4',
    name: '2025-03 实测点云',
    type: 'surveyed',
    projectName: '武黄高速改扩建工程',
    sectionId: 's1',
    sectionName: 'K15+000 ~ K18+000 路基段',
    date: '2025-03-18',
    color: '#00D4FF',
    visible: true,
    measures: ['方量', '坡比', '断面'],
  },
  {
    id: 'm5',
    name: 'K18-K22 设计模型',
    type: 'design',
    projectName: '武黄高速改扩建工程',
    sectionId: 's2',
    sectionName: 'K18+000 ~ K22+000 路基段',
    date: '2024-12-08',
    color: '#A0AEC0',
    visible: true,
    measures: ['设计方量', '设计坡比'],
  },
  {
    id: 'm6',
    name: 'K18-K22 实测点云',
    type: 'surveyed',
    projectName: '武黄高速改扩建工程',
    sectionId: 's2',
    sectionName: 'K18+000 ~ K22+000 路基段',
    date: '2025-03-20',
    color: '#00D4FF',
    visible: true,
    measures: ['方量', '坡比', '断面'],
  },
];

export const MOCK_RESULT: VolumeResult = {
  cutVolume: 8500,
  fillVolume: 3200,
  netVolume: 5300,
  slopeRatio: '1:1.50',
  difference: -300,
  designSource: '差异由设计模型白模与最新实测点云同范围网格对比计算，红色为实测低于设计，青色为实测高于设计。',
  status: 'deficit',
};

export const MOCK_SECTIONS = [
  { id: 's1', name: 'K15+000 ~ K18+000 路基段' },
  { id: 's2', name: 'K18+000 ~ K22+000 路基段' },
  { id: 's3', name: 'K22+000 ~ K25+000 桥梁段' },
];

export function generateHeatmapData(): HeatmapPoint[] {
  const points: HeatmapPoint[] = [];
  for (let x = -5; x <= 5; x += 1) {
    for (let y = -5; y <= 5; y += 1) {
      const diff = Math.sin(x * 0.5) * Math.cos(y * 0.5) * 0.8 + (Math.random() - 0.5) * 0.3;
      const z = 2 + diff * 2;
      points.push({ x, y, z, diff });
    }
  }
  return points;
}
