import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import type { UserPermission } from './types';
import { PERMISSION_LEVELS, MOCK_PERMISSIONS } from './constants';

interface PermissionSwitcherProps {
  current: UserPermission;
  onChange: (perm: UserPermission) => void;
}

export const PermissionSwitcher: React.FC<PermissionSwitcherProps> = ({ current, onChange }) => {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 px-3 py-1.5 rounded-lg border transition-all hover:scale-105"
        style={{
          backgroundColor: `${PERMISSION_LEVELS[current.level].color}20`,
          borderColor: `${PERMISSION_LEVELS[current.level].color}50`,
        }}
      >
        <span>{PERMISSION_LEVELS[current.level].icon}</span>
        <span className="text-sm font-medium" style={{ color: PERMISSION_LEVELS[current.level].color }}>
          {current.levelName}
        </span>
        <span className="text-xs text-slate-400 ml-1">({current.orgName.slice(0, 8)}...)</span>
        <ChevronDown className={`w-4 h-4 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="absolute top-full left-0 mt-2 w-80 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl z-50 overflow-hidden"
          >
            <div className="p-3 border-b border-slate-800">
              <span className="text-xs text-slate-500 uppercase tracking-wider">切换权限级别（模拟演示）</span>
            </div>
            {MOCK_PERMISSIONS.map((perm) => (
              <button
                key={perm.level}
                onClick={() => {
                  onChange(perm);
                  setOpen(false);
                }}
                className={`w-full px-4 py-3 flex items-start gap-3 hover:bg-slate-800 transition-colors border-l-2 ${
                  current.level === perm.level ? 'bg-slate-800/50' : 'border-transparent'
                }`}
                style={{ borderLeftColor: current.level === perm.level ? PERMISSION_LEVELS[perm.level].color : 'transparent' }}
              >
                <span className="text-xl">{PERMISSION_LEVELS[perm.level].icon}</span>
                <div className="text-left flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-slate-200">{perm.levelName}</span>
                    {current.level === perm.level && (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400">当前</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">{perm.orgName}</p>
                  <p className="text-xs text-slate-600 mt-1">数据范围: {perm.dataScope.slice(0, 20)}...</p>
                </div>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
