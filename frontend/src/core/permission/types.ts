export type PermissionLevel = 1 | 2 | 3;
export type DataScopeLevel = 'GROUP' | 'PROJECT' | 'SECTION';

export interface UserPermission {
  level: PermissionLevel;
  levelName: string;
  orgName: string;
  dataScope: string;
  scopeLevel?: DataScopeLevel;
  accessibleSections: string[];
  accessibleProjects?: string[];
  accessiblePiles?: string[];
  projects?: PermissionProject[];
}

export interface PermissionProject {
  projectId: string;
  sectionId?: string;
  orgId?: string;
  name: string;
  section?: string;
  mileage?: string;
  province?: string;
  city?: string;
}

export interface PileNode {
  id: string;
  name: string;
  type: 'section' | 'pile' | 'site';
  status: 'flying' | 'standby' | 'charging' | 'offline';
  children?: PileNode[];
}
