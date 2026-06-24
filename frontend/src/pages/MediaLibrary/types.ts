export interface DetectionBox {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  color: string;
  confidence: number;
}

export interface MediaItem {
  id: string;
  url: string;
  thumbnail: string;
  type: 'photo' | 'video' | 'panorama';
  pileNumber: string;
  timestamp: string;
  eventType: 'raw' | 'annotated';
  detections?: DetectionBox[];
  aiAnalysis?: string;
  tags?: string[];
  province: string;
  city: string;
  project: string;
  projectId: string;
  sectionId?: string;
  pileId?: string;
}

export type FilterState = {
  province: string;
  city: string;
  project: string;
  month: string;
  section: string;
  eventType: string;
  mediaType: string;
  search: string;
};
