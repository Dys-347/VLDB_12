import React, { useEffect, useRef } from 'react';

interface ProjectMarker {
  id: string;
  name: string;
  lng: number;
  lat: number;
  drones: number;
  flying: number;
  warning: number;
}

const PROJECTS: ProjectMarker[] = [
  { id: 'p1', name: '京港澳高速改扩建', lng: 114.3, lat: 30.6, drones: 8, flying: 4, warning: 2 },
  { id: 'p2', name: '沪昆高速智慧巡检', lng: 121.5, lat: 31.2, drones: 6, flying: 3, warning: 0 },
  { id: 'p3', name: '成渝高速桥梁专项', lng: 104.1, lat: 30.7, drones: 5, flying: 2, warning: 1 },
  { id: 'p4', name: '广深高速日常巡检', lng: 113.4, lat: 23.1, drones: 10, flying: 5, warning: 3 },
  { id: 'p5', name: '京哈高速路基监测', lng: 117.2, lat: 39.1, drones: 4, flying: 1, warning: 0 },
  { id: 'p6', name: '连霍高速西北段', lng: 87.6, lat: 43.8, drones: 3, flying: 0, warning: 1 },
];

export const ProvinceMap: React.FC = () => {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<any>(null);
  const markersRef = useRef<any[]>([]);
  const AMapRef = useRef<any>(null);
  const destroyTimer = useRef<any>(null);

  useEffect(() => {
    if (destroyTimer.current) {
      clearTimeout(destroyTimer.current);
      destroyTimer.current = null;
    }
    if (!mapRef.current || !(window as any).AMap) return;
    if (mapInstance.current) return;

    try {
      AMapRef.current = (window as any).AMap;
      const AMap = AMapRef.current;

      mapInstance.current = new AMap.Map(mapRef.current, {
        zoom: 5,
        center: [105.0, 35.0],
        viewMode: '2D',
        mapStyle: 'amap://styles/dark',
      });

      PROJECTS.forEach((proj) => {
        const statusColor = proj.flying > 0 ? '#00C9A7' : proj.warning > 0 ? '#FFB800' : '#4A5568';
        const content = document.createElement('div');
        content.innerHTML = `
          <div style="
            position: relative;
            width: 44px;
            height: 44px;
            display: flex;
            align-items: center;
            justify-content: center;
          ">
            <div style="
              position: absolute;
              inset: 0;
              border-radius: 50%;
              background: ${statusColor}30;
              animation: pulse-ring 2s infinite;
            "></div>
            <div style="
              position: absolute;
              inset: 6px;
              border-radius: 50%;
              background: ${statusColor};
              color: white;
              font-size: 14px;
              font-weight: bold;
              display: flex;
              align-items: center;
              justify-content: center;
              border: 2px solid white;
              box-shadow: 0 0 10px ${statusColor}80;
            ">${proj.drones}</div>
            <style>
              @keyframes pulse-ring {
                0% { transform: scale(1); opacity: 0.6; }
                100% { transform: scale(1.6); opacity: 0; }
              }
            </style>
          </div>
        `;

        const marker = new AMap.Marker({
          position: [proj.lng, proj.lat],
          content,
          offset: new AMap.Pixel(-22, -22),
        });

        const infoWindow = new AMap.InfoWindow({
          content: `
            <div style="padding: 8px 12px; background: #080A0E; border: 1px solid #1E2D3D; border-radius: 8px; color: white; min-width: 140px;">
              <div style="font-weight: 600; font-size: 13px; margin-bottom: 4px;">${proj.name}</div>
              <div style="font-size: 12px; color: #4A5568;">
                无人机: ${proj.drones} 架 | 飞行中: ${proj.flying}<br/>
                告警: ${proj.warning}
              </div>
            </div>
          `,
          offset: new AMap.Pixel(0, -30),
        });

        marker.on('click', () => {
          infoWindow.open(mapInstance.current, [proj.lng, proj.lat]);
        });

        mapInstance.current.add(marker);
        markersRef.current.push(marker);
      });
    } catch {}

    return () => {
      destroyTimer.current = setTimeout(() => {
        try {
          mapInstance.current?.destroy();
        } catch {}
        mapInstance.current = null;
      }, 100);
    };
  }, []);

  return (
    <div className="relative w-full h-full rounded-lg overflow-hidden border border-border-default bg-bg-panel">
      <div ref={mapRef} className="w-full h-full" />
      <div className="absolute top-4 left-4 bg-bg-panel/90 backdrop-blur px-3 py-2 rounded-lg border border-border-default/70 z-10">
        <div className="text-[11px] font-medium text-text-primary mb-1">项目无人机分布</div>
        <div className="text-[10px] text-text-secondary">实时更新 · 共 {PROJECTS.reduce((s, p) => s + p.drones, 0)} 架无人机在线</div>
      </div>
      <div className="absolute bottom-4 left-4 bg-bg-panel/90 backdrop-blur px-3 py-2 rounded-lg border border-border-default/70 z-10">
        <div className="flex items-center gap-3 text-[10px]">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-teal-primary border border-white" />
            <span className="text-text-secondary">飞行中</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-amber-alert border border-white" />
            <span className="text-text-secondary">告警/待机</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full bg-text-muted border border-white" />
            <span className="text-text-secondary">离线</span>
          </div>
        </div>
      </div>
    </div>
  );
};
