import type { MediaItem } from './types';

const SECTION_PROJECT_META: Record<string, Pick<MediaItem, 'province' | 'city' | 'project' | 'projectId'>> = {
  section1: { province: '湖北', city: '黄冈', project: '麻阳北高速项目', projectId: 'mayangbei' },
  section2: { province: '湖北', city: '武汉', project: '武黄改扩建项目', projectId: 'wuhuang' },
  section3: { province: '湖北', city: '荆州', project: '荆宜高速监理项目', projectId: 'jingyi' },
};

const withProjectScope = (items: Omit<MediaItem, 'province' | 'city' | 'project' | 'projectId'>[]): MediaItem[] =>
  items.map((item) => ({
    ...item,
    ...(SECTION_PROJECT_META[item.sectionId || 'section1'] ?? SECTION_PROJECT_META.section1),
  }));

const photoItems: Omit<MediaItem, 'province' | 'city' | 'project' | 'projectId'>[] = [
  {
    id: '1',
    url: 'https://placehold.co/800x600/10b981/ffffff?text=照片一',
    thumbnail: 'https://placehold.co/400x300/10b981/ffffff?text=照片一',
    type: 'photo',
    pileNumber: 'K15+320',
    timestamp: '2025-04-13T14:32:15',
    eventType: 'annotated',
    sectionId: 'section1',
    pileId: 'p1',
    tags: ['安全帽', '反光衣', '人员聚集'],
    aiAnalysis: '检测到12名施工人员，其中1人未正确佩戴安全帽，已标记为违规。',
    detections: [
      { x: 80, y: 60, w: 40, h: 50, label: '👷 安全', color: '#00C9A7', confidence: 0.94 },
      { x: 180, y: 80, w: 35, h: 45, label: '⚠️ 违规', color: '#FF3B30', confidence: 0.87 },
    ]
  },
  {
    id: '2',
    url: 'https://placehold.co/800x600/10b981/ffffff?text=照片二',
    thumbnail: 'https://placehold.co/400x300/10b981/ffffff?text=照片二',
    type: 'photo',
    pileNumber: 'K12+500',
    timestamp: '2025-04-13T11:20:08',
    eventType: 'annotated',
    sectionId: 'section1',
    pileId: 'p2',
    tags: ['路面裂缝', '紧急事件'],
    aiAnalysis: '发现横向裂缝，长度约2.3m，宽度3mm。评定为轻度病害。',
    detections: [
      { x: 120, y: 200, w: 160, h: 20, label: '🕳️ 裂缝', color: '#FF3B30', confidence: 0.91 },
    ]
  },
  {
    id: '3',
    url: 'https://placehold.co/800x600/10b981/ffffff?text=照片三',
    thumbnail: 'https://placehold.co/400x300/10b981/ffffff?text=照片三',
    type: 'photo',
    pileNumber: 'K8+150',
    timestamp: '2025-04-12T16:45:33',
    eventType: 'annotated',
    sectionId: 'section1',
    pileId: 'p3',
    tags: ['锥桶', '围挡', '标准施工'],
    aiAnalysis: '施工现场布置规范，安全锥桶摆放间距符合要求，围挡完整无破损。',
    detections: [
      { x: 50, y: 180, w: 20, h: 20, label: '🚧 锥桶', color: '#00D4FF', confidence: 0.89 },
      { x: 220, y: 100, w: 50, h: 60, label: '👷 安全', color: '#00C9A7', confidence: 0.95 },
    ]
  },
  {
    id: '4',
    url: 'https://placehold.co/800x600/10b981/ffffff?text=照片四',
    thumbnail: 'https://placehold.co/400x300/10b981/ffffff?text=照片四',
    type: 'photo',
    pileNumber: 'K20+400',
    timestamp: '2025-04-12T10:15:22',
    eventType: 'raw',
    sectionId: 'section1',
    pileId: 'p4',
    tags: ['路基', '日常巡检'],
    aiAnalysis: '路基段巡检正常，无明显病害。边坡稳定，排水沟畅通。'
  },
  {
    id: '5',
    url: 'https://placehold.co/800x600/10b981/ffffff?text=照片五',
    thumbnail: 'https://placehold.co/400x300/10b981/ffffff?text=照片五',
    type: 'photo',
    pileNumber: 'K35+100',
    timestamp: '2025-04-11T14:20:10',
    eventType: 'annotated',
    sectionId: 'section2',
    pileId: 'p5',
    tags: ['土方', '堆载', '未覆盖'],
    aiAnalysis: '土方堆载未覆盖防尘网，存在扬尘隐患。建议立即整改。',
    detections: [
      { x: 60, y: 120, w: 120, h: 80, label: '🟫 土堆', color: '#FFB800', confidence: 0.88 },
    ]
  },
  {
    id: '6',
    url: 'https://placehold.co/800x600/10b981/ffffff?text=照片六',
    thumbnail: 'https://placehold.co/400x300/10b981/ffffff?text=照片六',
    type: 'photo',
    pileNumber: 'K38+200',
    timestamp: '2025-04-10T11:00:00',
    eventType: 'raw',
    sectionId: 'section2',
    pileId: 'p6',
    tags: ['路面', '摊铺'],
    aiAnalysis: '沥青摊铺作业正常，温度控制符合规范，压实度满足设计要求。'
  },
  {
    id: '7',
    url: 'https://placehold.co/800x600/10b981/ffffff?text=照片七',
    thumbnail: 'https://placehold.co/400x300/10b981/ffffff?text=照片七',
    type: 'photo',
    pileNumber: 'K40+500',
    timestamp: '2025-04-10T08:45:12',
    eventType: 'annotated',
    sectionId: 'section2',
    pileId: 'p7',
    tags: ['设备故障', '吊车'],
    aiAnalysis: '现场吊车支腿未完全展开，存在倾覆风险。已通知停工整改。',
    detections: [
      { x: 150, y: 80, w: 100, h: 120, label: '🏗️ 吊车', color: '#FF3B30', confidence: 0.93 },
    ]
  },
  {
    id: '8',
    url: 'https://placehold.co/800x600/10b981/ffffff?text=照片八',
    thumbnail: 'https://placehold.co/400x300/10b981/ffffff?text=照片八',
    type: 'photo',
    pileNumber: 'K42+800',
    timestamp: '2025-04-09T15:30:45',
    eventType: 'annotated',
    sectionId: 'section2',
    pileId: 'p8',
    tags: ['交安设施', '标志牌'],
    aiAnalysis: '交通标志牌安装位置正确，反光膜完好，立柱垂直度符合规范。'
  },
  {
    id: '9',
    url: 'https://placehold.co/800x600/10b981/ffffff?text=照片九',
    thumbnail: 'https://placehold.co/400x300/10b981/ffffff?text=照片九',
    type: 'photo',
    pileNumber: 'K50+100',
    timestamp: '2025-04-09T10:10:10',
    eventType: 'raw',
    sectionId: 'section3',
    pileId: 'p9',
    tags: ['绿化', '边坡'],
    aiAnalysis: '边坡绿化长势良好，喷播草种覆盖率达到95%以上，无裸露黄土。'
  },
  {
    id: '10',
    url: 'https://placehold.co/800x600/10b981/ffffff?text=照片十',
    thumbnail: 'https://placehold.co/400x300/10b981/ffffff?text=照片十',
    type: 'photo',
    pileNumber: 'K55+200',
    timestamp: '2025-04-08T13:25:00',
    eventType: 'annotated',
    sectionId: 'section3',
    pileId: 'p10',
    tags: ['积水', '排水'],
    aiAnalysis: '路基右侧存在局部积水，排水不畅。建议疏通排水沟，防止路基软化。',
    detections: [
      { x: 200, y: 180, w: 100, h: 40, label: '💧 积水', color: '#00D4FF', confidence: 0.86 },
    ]
  },
  {
    id: '11',
    url: 'https://placehold.co/800x600/3b82f6/ffffff?text=视频一',
    thumbnail: 'https://placehold.co/400x300/3b82f6/ffffff?text=视频一',
    type: 'video',
    pileNumber: 'K18+900',
    timestamp: '2025-04-11T09:30:00',
    eventType: 'raw',
    sectionId: 'section1',
    pileId: 'p1',
    tags: ['全景', '桥梁', '竣工记录'],
    aiAnalysis: '桥梁全景拍摄，结构完整，支座无明显位移，伸缩缝状态良好。'
  },
  {
    id: '12',
    url: 'https://placehold.co/800x600/8b5cf6/ffffff?text=全景一',
    thumbnail: 'https://placehold.co/400x300/8b5cf6/ffffff?text=全景一',
    type: 'panorama',
    pileNumber: 'K30+000',
    timestamp: '2025-04-08T09:00:00',
    eventType: 'raw',
    sectionId: 'section1',
    pileId: 'p4',
    tags: ['全景', '终点', '交付'],
    aiAnalysis: '标段终点全景记录，路面标线清晰，护栏安装牢固，具备交付条件。'
  },
];

export const MOCK_MEDIA: MediaItem[] = withProjectScope(photoItems);

export const PROJECT_SCOPES = [
  { province: 'all', city: 'all', projectId: 'all', project: '全部项目' },
  ...Object.values(SECTION_PROJECT_META).map((meta) => ({
    province: meta.province,
    city: meta.city,
    projectId: meta.projectId,
    project: meta.project,
  })),
];

export const SECTIONS = [
  { id: 'all', name: '全部标段' },
  { id: 'section1', name: '武黄高速一标段' },
  { id: 'section2', name: '武黄高速二标段' },
  { id: 'section3', name: '武黄高速三标段' },
];

export const MONTHS = [
  { id: 'all', name: '全部时间' },
  { id: '2025-04', name: '2025年4月' },
  { id: '2025-03', name: '2025年3月' },
  { id: '2025-02', name: '2025年2月' },
];

export const EVENT_TYPES = [
  { id: 'all', name: '全部类型', color: '#4A5568' },
  { id: 'raw', name: '原始照片', color: '#00C9A7' },
  { id: 'annotated', name: '大模型标注过的照片', color: '#FFB800' },
];

export const MEDIA_TYPES = [
  { id: 'all', name: '全部媒体', icon: '▣' },
  { id: 'photo', name: '照片', icon: '📷' },
  { id: 'video', name: '视频', icon: '🎬' },
  { id: 'panorama', name: '全景', icon: '🌐' },
];
