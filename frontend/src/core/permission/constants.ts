import type { PermissionLevel, UserPermission } from './types';

export const PERMISSION_LEVELS: Record<PermissionLevel, { name: string; icon: string; color: string }> = {
  1: { name: '集团级管理员', icon: 'G', color: '#ef4444' },
  2: { name: '项目级管理员', icon: 'P', color: '#f59e0b' },
  3: { name: '标段级管理员', icon: 'S', color: '#3b82f6' },
};

const demoProjects = [
  {
    projectId: 'mayangbei',
    sectionId: 'section1',
    orgId: 'org-mayangbei',
    name: '麻阳北高速项目',
    section: '麻阳北一标',
    mileage: 'K0+000 ~ K18+500',
    province: '湖北',
    city: '黄冈',
  },
  {
    projectId: 'mayangbei',
    sectionId: 'section2',
    orgId: 'org-mayangbei',
    name: '麻阳北高速项目',
    section: '麻阳北二标',
    mileage: 'K18+500 ~ K36+200',
    province: '湖北',
    city: '黄冈',
  },
  {
    projectId: 'wuhuang',
    sectionId: 'section3',
    orgId: 'org-wuhuang',
    name: '武黄改扩建项目',
    section: '武黄一标',
    mileage: 'K1200+000 ~ K1230+000',
    province: '湖北',
    city: '武汉',
  },
  {
    projectId: 'jingyi',
    sectionId: 'section4',
    orgId: 'org-jingyi',
    name: '荆宜高速监理项目',
    section: '荆宜监理标',
    mileage: 'K60+000 ~ K91+000',
    province: '湖北',
    city: '荆州',
  },
];

export const MOCK_PERMISSIONS: UserPermission[] = [
  {
    level: 1,
    levelName: '集团级管理员',
    orgName: '湖北高创工程咨询有限公司',
    dataScope: '集团内全部项目、标段、设备、地图和资源',
    scopeLevel: 'GROUP',
    accessibleProjects: ['mayangbei', 'wuhuang', 'jingyi'],
    accessibleSections: ['section1', 'section2', 'section3', 'section4'],
    projects: demoProjects,
  },
  {
    level: 2,
    levelName: '项目级管理员',
    orgName: '麻阳北高速项目',
    dataScope: '麻阳北高速项目全部标段、设备、地图和资源',
    scopeLevel: 'PROJECT',
    accessibleProjects: ['mayangbei'],
    accessibleSections: ['section1', 'section2'],
    projects: demoProjects.filter((project) => project.projectId === 'mayangbei'),
  },
  {
    level: 3,
    levelName: '标段级管理员',
    orgName: '麻阳北一标',
    dataScope: '麻阳北一标范围内的设备、地图、航线和资源',
    scopeLevel: 'SECTION',
    accessibleProjects: ['mayangbei'],
    accessibleSections: ['section1'],
    accessiblePiles: ['p1', 'p2', 'p3', 'p4'],
    projects: demoProjects.filter((project) => project.sectionId === 'section1'),
  },
];
