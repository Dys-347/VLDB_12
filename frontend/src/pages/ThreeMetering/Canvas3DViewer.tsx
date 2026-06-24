import React, { useEffect, useRef, useState } from 'react';
import type { HeatmapPoint } from './types';

interface Canvas3DViewerProps {
  heatmapData: HeatmapPoint[];
  showHeatmap: boolean;
  showGrid: boolean;
  showDesign: boolean;
  showSurveyed: boolean;
  autoRotate: boolean;
}

export const Canvas3DViewer: React.FC<Canvas3DViewerProps> = ({
  heatmapData,
  showHeatmap,
  showGrid,
  showDesign,
  showSurveyed,
  autoRotate,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [rotation, setRotation] = useState({ x: 0.4, y: 0.6 });
  const isDragging = useRef(false);
  const lastMouse = useRef({ x: 0, y: 0 });
  const animationRef = useRef<number | undefined>(undefined);

  // 3D to 2D projection
  const project = (x: number, y: number, z: number, cx: number, cy: number, scale: number) => {
    const cosY = Math.cos(rotation.y);
    const sinY = Math.sin(rotation.y);
    const cosX = Math.cos(rotation.x);
    const sinX = Math.sin(rotation.x);

    const rx = x * cosY - z * sinY;
    const rz = x * sinY + z * cosY;
    const ry = y * cosX - rz * sinX;
    const rz2 = y * sinX + rz * cosX;

    const perspective = 400 / (400 + rz2 * 30 + 200);
    return {
      x: cx + rx * scale * perspective,
      y: cy - ry * scale * perspective,
      z: rz2,
      scale: perspective,
    };
  };

  const draw = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const cx = width / 2;
    const cy = height / 2 + 50;
    const scale = 50;

    ctx.clearRect(0, 0, width, height);

    // Background gradient
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, '#080A0E');
    grad.addColorStop(1, '#0B1018');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Draw base grid
    if (showGrid) {
      ctx.strokeStyle = 'rgba(74, 85, 104, 0.3)';
      ctx.lineWidth = 1;
      for (let i = -6; i <= 6; i++) {
        const p1 = project(i, 0, -6, cx, cy, scale);
        const p2 = project(i, 0, 6, cx, cy, scale);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();

        const p3 = project(-6, 0, i, cx, cy, scale);
        const p4 = project(6, 0, i, cx, cy, scale);
        ctx.beginPath();
        ctx.moveTo(p3.x, p3.y);
        ctx.lineTo(p4.x, p4.y);
        ctx.stroke();
      }
    }

    // Sort heatmap points by depth for proper rendering
    const sortedPoints = [...heatmapData]
      .map((p) => ({
        ...p,
        projected: project(p.x, p.z, p.y, cx, cy, scale),
      }))
      .sort((a, b) => b.projected.z - a.projected.z);

    // Draw design model surface (wireframe style)
    if (showDesign) {
      ctx.strokeStyle = 'rgba(160, 174, 192, 0.5)';
      ctx.lineWidth = 1;
      for (let i = 0; i < sortedPoints.length - 1; i++) {
        const a = sortedPoints[i];
        const b = sortedPoints[i + 1];
        if (Math.abs(a.x - b.x) <= 1.1 && Math.abs(a.y - b.y) <= 0.1) {
          ctx.beginPath();
          ctx.moveTo(a.projected.x, a.projected.y);
          ctx.lineTo(b.projected.x, b.projected.y);
          ctx.stroke();
        }
      }
    }

    // Draw heatmap bars
    if (showHeatmap) {
      sortedPoints.forEach((p) => {
        const size = 12 * p.projected.scale;
        let color: string;
        if (p.diff > 0.3) color = 'rgba(16, 185, 129, 0.85)'; // Green - excess
        else if (p.diff < -0.3) color = 'rgba(239, 68, 68, 0.85)'; // Red - deficit
        else color = 'rgba(160, 174, 192, 0.5)'; // Gray - qualified

        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(p.projected.x, p.projected.y, size / 2, 0, Math.PI * 2);
        ctx.fill();

        // Glow effect for significant differences
        if (Math.abs(p.diff) > 0.3) {
          ctx.shadowColor = color.replace('0.85', '0.3');
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.arc(p.projected.x, p.projected.y, size / 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      });
    }

    // Draw surveyed model points
    if (showSurveyed) {
      ctx.fillStyle = '#00D4FF';
      sortedPoints.forEach((p) => {
        const surveyedZ = p.z + p.diff * 0.5;
        const proj = project(p.x, surveyedZ, p.y, cx, cy, scale);
        const size = 3 * proj.scale;
        ctx.beginPath();
        ctx.arc(proj.x, proj.y, size, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // Axis labels
    ctx.fillStyle = '#64748b';
    ctx.font = '12px Inter';
    ctx.fillText('X', width - 30, cy);
    ctx.fillText('Z', cx + 10, 30);
  };

  useEffect(() => {
    draw();
  }, [rotation, heatmapData, showHeatmap, showGrid, showDesign, showSurveyed]);

  useEffect(() => {
    if (!autoRotate) {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
      return;
    }
    const animate = () => {
      setRotation((r) => ({ ...r, y: r.y + 0.003 }));
      animationRef.current = requestAnimationFrame(animate);
    };
    animationRef.current = requestAnimationFrame(animate);
    return () => {
      if (animationRef.current) cancelAnimationFrame(animationRef.current);
    };
  }, [autoRotate]);

  const handleMouseDown = (e: React.MouseEvent) => {
    isDragging.current = true;
    lastMouse.current = { x: e.clientX, y: e.clientY };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging.current) return;
    const dx = e.clientX - lastMouse.current.x;
    const dy = e.clientY - lastMouse.current.y;
    lastMouse.current = { x: e.clientX, y: e.clientY };
    setRotation((r) => ({ y: r.y + dx * 0.01, x: Math.max(-1, Math.min(1, r.x - dy * 0.01)) }));
  };

  const handleMouseUp = () => {
    isDragging.current = false;
  };

  return (
    <canvas
      ref={canvasRef}
      width={800}
      height={600}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      className="w-full h-full cursor-grab active:cursor-grabbing"
    />
  );
};
