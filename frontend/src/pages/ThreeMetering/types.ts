export interface SurveyModel {
  id: string;
  name: string;
  type: 'design' | 'surveyed';
  projectName: string;
  sectionId: string;
  sectionName: string;
  date: string;
  color: string;
  visible: boolean;
  measures: string[];
}

export interface VolumeResult {
  cutVolume: number;
  fillVolume: number;
  netVolume: number;
  slopeRatio: string;
  difference: number;
  designSource: string;
  status: 'excess' | 'deficit' | 'qualified';
}

export interface HeatmapPoint {
  x: number;
  y: number;
  z: number;
  diff: number;
}
