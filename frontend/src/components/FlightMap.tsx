import React, { useEffect, useRef } from 'react';
import type { FlightDevice, FlightDeviceStatus } from '../api/flight';

// 复用全局 AMap 声明（PileMap 中已定义）
const getAMap = () => (window as any).AMap;

interface FlightMapProps {
  devices: FlightDevice[];
  selectedStatus: FlightDeviceStatus | null;
}

// 机场固定坐标（fallback，实际应从设备数据或后端获取）
const DOCK_POSITIONS: Record<string, [number, number]> = {
  'dock3-001': [114.385, 30.594],
  'dock3-002': [114.4012, 30.6031],
};

export const FlightMap: React.FC<FlightMapProps> = ({ devices, selectedStatus }) => {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<any>(null);
  const aircraftMarker = useRef<any>(null);
  const dockMarker = useRef<any>(null);
  const trackLine = useRef<any>(null);
  const trackPoints = useRef<[number, number][]>([]);

  const hasAMap = !!getAMap();

  // 初始化地图
  useEffect(() => {
    if (!mapRef.current || !hasAMap) return;

    const AMap = getAMap();
    mapInstance.current = new AMap.Map(mapRef.current, {
      zoom: 16,
      center: [114.393, 30.598],
      pitch: 55,
      rotation: 0,
      viewMode: '3D',
      layers: [
        new AMap.TileLayer.Satellite(),
        new AMap.TileLayer.RoadNet(),
      ],
      showBuildingBlock: true,
      skyColor: '#0f172a',
    });

    // 插件可能未加载，用 try/catch
    try {
      mapInstance.current.add([
        new AMap.Scale(),
        new AMap.ToolBar({ position: 'RB' }),
      ]);
    } catch { /* ignore */ }

    // 机场标记
    const dockContent = document.createElement('div');
    dockContent.innerHTML = `
      <div style="position:relative;width:36px;height:36px;">
        <div style="
          width:36px;height:36px;background:linear-gradient(135deg,#3b82f6,#1d4ed8);
          border-radius:8px;display:flex;align-items:center;justify-content:center;
          box-shadow:0 0 16px rgba(59,130,246,0.5);border:2px solid rgba(255,255,255,0.9);
        ">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="white">
            <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
          </svg>
        </div>
        <div style="
          position:absolute;top:-20px;left:50%;transform:translateX(-50%);
          background:#1e40af;color:white;padding:2px 8px;border-radius:4px;
          font-size:11px;white-space:nowrap;font-weight:500;
          box-shadow:0 2px 8px rgba(0,0,0,0.3);
        ">机场</div>
      </div>
    `;

    dockMarker.current = new AMap.Marker({
      position: DOCK_POSITIONS['dock3-001'] || [114.385, 30.594],
      content: dockContent,
      offset: new AMap.Pixel(-18, -18),
    });
    mapInstance.current.add(dockMarker.current);

    // 飞机标记
    const aircraftContent = document.createElement('div');
    aircraftContent.innerHTML = `
      <div style="position:relative;width:32px;height:32px;">
        <div id="aircraft-dot" style="
          width:32px;height:32px;background:linear-gradient(135deg,#10b981,#059669);
          border-radius:50%;display:flex;align-items:center;justify-content:center;
          box-shadow:0 0 20px rgba(16,185,129,0.6);border:2px solid white;
          transition:transform 0.3s;
        ">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="white" id="aircraft-icon">
            <path d="M12 2L4.5 20.29l.71.71L12 18l6.79 3 .71-.71z"/>
          </svg>
        </div>
        <div id="aircraft-label" style="
          position:absolute;top:-22px;left:50%;transform:translateX(-50%);
          background:#10b981;color:white;padding:2px 8px;border-radius:4px;
          font-size:11px;white-space:nowrap;font-weight:500;
          box-shadow:0 2px 8px rgba(0,0,0,0.3);
        ">就绪</div>
      </div>
    `;

    aircraftMarker.current = new AMap.Marker({
      position: DOCK_POSITIONS['dock3-001'] || [114.385, 30.594],
      content: aircraftContent,
      offset: new AMap.Pixel(-16, -16),
    });
    mapInstance.current.add(aircraftMarker.current);

    // 航迹线
    trackLine.current = new AMap.Polyline({
      path: [],
      strokeColor: '#10b981',
      strokeWeight: 4,
      strokeOpacity: 0.7,
      strokeStyle: 'solid',
      // showDir: true,
    });
    mapInstance.current.add(trackLine.current);

    return () => {
      if (mapInstance.current) {
        mapInstance.current.destroy();
        mapInstance.current = null;
      }
    };
  }, [hasAMap]);

  // 更新飞机位置和状态
  useEffect(() => {
    if (!aircraftMarker.current || !mapInstance.current || !selectedStatus) return;

    const pos: [number, number] = [selectedStatus.longitude, selectedStatus.latitude];

    // 更新位置
    aircraftMarker.current.setPosition(pos);

    // 更新航迹
    trackPoints.current.push(pos);
    if (trackPoints.current.length > 200) {
      trackPoints.current = trackPoints.current.slice(-200);
    }
    trackLine.current?.setPath(trackPoints.current);

    // 更新标签和旋转
    const content = aircraftMarker.current.getContent() as HTMLElement;
    if (content) {
      const label = content.querySelector('#aircraft-label') as HTMLElement;
      const dot = content.querySelector('#aircraft-dot') as HTMLElement;

      if (label) {
        const statusText: Record<string, string> = {
          IDLE: '空闲',
          READY: '就绪',
          IN_FLIGHT: '飞行中',
          RETURNING: '返航中',
          CHARGING: '充电中',
          OFFLINE: '离线',
          WARNING: '异常',
        };
        label.textContent = statusText[selectedStatus.status] || selectedStatus.status;
      }

      // 根据速度旋转图标（模拟机头方向）
      if (dot && selectedStatus.speedMetersPerSecond > 0.5) {
        const angle = Math.random() * 360; // 实际应从飞控API获取航向角
        dot.style.transform = `rotate(${angle}deg)`;
      }
    }

    // 地图跟随飞机
    if (selectedStatus.status === 'IN_FLIGHT' || selectedStatus.status === 'RETURNING') {
      mapInstance.current.setCenter(pos);
    }
  }, [selectedStatus]);

  // 当切换设备时，更新机场位置
  useEffect(() => {
    if (!dockMarker.current || !mapInstance.current) return;

    const selectedDevice = devices.find(
      (d) => d.deviceId === selectedStatus?.deviceId
    );
    if (selectedDevice && DOCK_POSITIONS[selectedDevice.dockId]) {
      dockMarker.current.setPosition(DOCK_POSITIONS[selectedDevice.dockId]);
    }
  }, [devices, selectedStatus?.deviceId]);

  if (!hasAMap) {
    return (
      <div className="w-full h-full rounded-2xl border border-dashed border-slate-700 bg-slate-950/40 flex items-center justify-center">
        <div className="text-center">
          <div className="text-sm text-slate-400 mb-1">高德地图 API 加载失败</div>
          <div className="text-xs text-slate-500">请检查网络连接后刷新页面</div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full rounded-2xl overflow-hidden border border-slate-800">
      <div ref={mapRef} className="w-full h-full" />
      {/* 左上角图例 */}
      <div className="absolute top-3 left-3 bg-slate-900/90 backdrop-blur px-3 py-2 rounded-lg border border-slate-700 z-10">
        <div className="flex items-center gap-3 text-xs">
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded bg-blue-500" />
            <span className="text-slate-300">机场</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-3 h-3 rounded-full bg-emerald-500" />
            <span className="text-slate-300">飞机</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-4 h-0.5 bg-emerald-500/70" />
            <span className="text-slate-300">航迹</span>
          </div>
        </div>
      </div>
      {/* 右上角地图类型 */}
      <div className="absolute top-3 right-3 bg-slate-900/90 backdrop-blur px-2 py-1 rounded-lg border border-slate-700 z-10">
        <span className="text-[11px] text-slate-400">卫星 3D</span>
      </div>
    </div>
  );
};
