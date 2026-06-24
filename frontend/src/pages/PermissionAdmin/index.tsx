import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import Layout from '@/components/Layout';
import {
  Users, Shield, GitBranch, Plus, Trash2, Edit2, ChevronRight, ChevronDown,
  Search, Save
} from 'lucide-react';
import {
  fetchPeople, savePerson, deletePerson, fetchOrg, saveOrg, fetchMatrix, saveMatrix,
} from '../../api/permission';
import type { Person, OrgNode, MatrixCell } from '../../api/permission';
import { useAuthSession } from '../../components/AuthSessionContext';

const ROLES = ['集团级管理员', '项目级管理员', '标段级管理员'];
const MODULES = ['态势感知', '巡检任务', '巡检航线', '项目监控', '飞行执行', '数据资产', '智能分析', '问题整改', '报告资料', '三维测量', '设备运维', '系统管理'];
const ACTIONS: { key: keyof MatrixCell; label: string; className: string }[] = [
  { key: 'view', label: '查看', className: 'accent-teal-primary' },
  { key: 'edit', label: '编辑', className: 'accent-cyan-info' },
  { key: 'delete', label: '删除', className: 'accent-red-danger' },
  { key: 'export', label: '导出', className: 'accent-amber-alert' },
  { key: 'approve', label: '审批', className: 'accent-purple-400' },
  { key: 'push', label: '推送', className: 'accent-green-hud' },
];

const getResultData = <T,>(response: unknown): T | undefined => {
  if (!response || typeof response !== 'object' || !('data' in response)) {
    return undefined;
  }
  return (response as { data?: T }).data;
};

const isMatrixRecord = (value: unknown): value is Record<string, MatrixCell[]> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

const OrgTree: React.FC<{
  nodes: OrgNode[];
  expanded: Set<string>;
  toggle: (id: string) => void;
  selectedId: string | null;
  onSelect: (id: string) => void;
}> = ({ nodes, expanded, toggle, selectedId, onSelect }) => {
  return (
    <div className="space-y-1">
      {nodes.map((node) => {
        const isExpanded = expanded.has(node.id);
        const hasChildren = !!node.children?.length;
        const isSelected = selectedId === node.id;
        return (
          <div key={node.id}>
            <div
              onClick={() => onSelect(node.id)}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer transition-colors text-[11px] ${
                isSelected ? 'bg-teal-primary/10 text-teal-primary' : 'text-text-secondary hover:bg-bg-surface'
              }`}
            >
              {hasChildren && (
                <button
                  onClick={(e) => { e.stopPropagation(); toggle(node.id); }}
                  className="p-0.5 hover:bg-bg-surface rounded text-text-muted"
                >
                  {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                </button>
              )}
              {!hasChildren && <span className="w-4" />}
              <GitBranch className="w-3.5 h-3.5 text-text-muted" />
              <span className="truncate">{node.name}</span>
            </div>
            {hasChildren && isExpanded && (
              <div className="pl-4 border-l border-border-default ml-4 mt-1">
                <OrgTree nodes={node.children!} expanded={expanded} toggle={toggle} selectedId={selectedId} onSelect={onSelect} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};

export const PermissionAdmin: React.FC = () => {
  const { permission, permissionCodes } = useAuthSession();
  const [activeTab, setActiveTab] = useState<'people' | 'matrix' | 'org'>('people');
  const [expanded, setExpanded] = useState<Set<string>>(new Set(['o1', 'o2', 'o5']));
  const [selectedOrgId, setSelectedOrgId] = useState<string>('o1');
  const [people, setPeople] = useState<Person[]>([]);
  const [matrix, setMatrix] = useState<Record<string, MatrixCell[]>>({});
  const [org, setOrg] = useState<OrgNode[]>([]);
  const [search, setSearch] = useState('');
  const [editingPerson, setEditingPerson] = useState<Person | null>(null);
  const [showPersonForm, setShowPersonForm] = useState(false);
  const [loading, setLoading] = useState(false);
  const canAddPeople = permissionCodes.includes('user:add');
  const canUpdatePermission = permissionCodes.includes('user:update');
  const canDeletePeople = permissionCodes.includes('user:delete');

  useEffect(() => {
    loadData();
  }, []);

  const MOCK_PEOPLE: Person[] = [
    { id: 'u1', name: '张伟', role: '集团级管理员', dept: '集团总部', status: 'active' },
    { id: 'u2', name: '李强', role: '项目级管理员', dept: '麻阳北高速项目', status: 'active' },
    { id: 'u3', name: '王芳', role: '标段级管理员', dept: '麻阳北一标', status: 'active' },
    { id: 'u4', name: '赵敏', role: '标段级管理员', dept: '麻阳北二标', status: 'active' },
    { id: 'u5', name: '刘洋', role: '项目级管理员', dept: '武黄改扩建项目', status: 'inactive' },
  ];

  const MOCK_ORG: OrgNode[] = [
    { id: 'o1', name: '集团总部', children: [
      { id: 'o2', name: '武黄高速项目', children: [
        { id: 'o3', name: '一标段' },
        { id: 'o4', name: '二标段' },
        { id: 'o5', name: '三标段', children: [
          { id: 'o6', name: '桥梁工区' },
          { id: 'o7', name: '路基工区' },
        ]},
      ]},
    ]},
  ];

  const MOCK_MATRIX: Record<string, MatrixCell[]> = {
    '集团级管理员': MODULES.map(() => ({ view: true, edit: true, delete: true, export: true, approve: true, push: true })),
    '项目级管理员': MODULES.map((module) => ({ view: true, edit: module !== '系统管理', delete: false, export: true, approve: ['问题整改', '报告资料', '巡检任务'].includes(module), push: ['巡检任务', '问题整改', '报告资料'].includes(module) })),
    '标段级管理员': MODULES.map((module) => ({
      view: !['飞行执行', '设备运维', '系统管理'].includes(module),
      edit: ['巡检航线', '巡检任务', '报告资料', '问题整改'].includes(module),
      delete: false,
      export: ['数据资产', '报告资料', '三维测量'].includes(module),
      approve: module === '问题整改',
      push: module === '问题整改',
    })),
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [pRes, oRes, mRes] = await Promise.all([fetchPeople(), fetchOrg(), fetchMatrix()]);
      const peopleData = getResultData<Person[]>(pRes);
      const orgData = getResultData<OrgNode[]>(oRes);
      const matrixData = getResultData<Record<string, MatrixCell[]>>(mRes);

      setPeople(Array.isArray(peopleData) ? peopleData : MOCK_PEOPLE);
      setOrg(Array.isArray(orgData) ? orgData : MOCK_ORG);
      setMatrix(isMatrixRecord(matrixData) ? matrixData : MOCK_MATRIX);
    } catch (e: any) {
      setPeople(MOCK_PEOPLE);
      setOrg(MOCK_ORG);
      setMatrix(MOCK_MATRIX);
    } finally {
      setLoading(false);
    }
  };

  const toggleExpanded = (id: string) => {
    const next = new Set(expanded);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setExpanded(next);
  };

  const filteredPeople = people.filter((p) =>
    p.name.includes(search) || p.role.includes(search) || p.dept.includes(search)
  );

  const handleSavePerson = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!canAddPeople) {
      alert('当前账号没有人员新增/编辑权限');
      return;
    }
    const form = e.currentTarget;
    const fd = new FormData(form);
    const data: Person = {
      id: editingPerson?.id || `u${Date.now()}`,
      name: String(fd.get('name')),
      role: String(fd.get('role')),
      dept: String(fd.get('dept')),
      status: String(fd.get('status')) as any,
    };
    try {
      await savePerson(data);
      setShowPersonForm(false);
      setEditingPerson(null);
      loadData();
    } catch (e: any) {
      alert(e.message || '保存失败');
    }
  };

  const handleDeletePerson = async (id: string) => {
    if (!canDeletePeople) {
      alert('当前账号没有人员删除权限');
      return;
    }
    if (!confirm('确定删除该人员？')) return;
    try {
      await deletePerson(id);
      loadData();
    } catch (e: any) {
      alert(e.message || '删除失败');
    }
  };

  const toggleMatrix = async (role: string, idx: number, key: keyof MatrixCell) => {
    if (!canUpdatePermission) {
      alert('当前账号没有权限矩阵维护权限');
      return;
    }
    const copy: Record<string, MatrixCell[]> = JSON.parse(JSON.stringify(matrix));
    const row = [...(copy[role] || MOCK_MATRIX[role] || MODULES.map(() => ({ view: false, edit: false, delete: false, export: false, approve: false, push: false })))];
    const existingCell = row[idx] || {};
    const cell: MatrixCell = {
      view: existingCell.view ?? false,
      edit: existingCell.edit ?? false,
      delete: existingCell.delete ?? false,
      export: existingCell.export ?? false,
      approve: existingCell.approve ?? false,
      push: existingCell.push ?? false,
    };
    cell[key] = !cell[key];
    if (key !== 'view' && cell[key]) cell.view = true;
    if (key === 'view' && !cell.view) {
      cell.edit = false;
      cell.delete = false;
      cell.export = false;
      cell.approve = false;
      cell.push = false;
    }
    row[idx] = cell;
    copy[role] = row;
    setMatrix(copy);
    try {
      await saveMatrix(copy);
    } catch (e: any) {
      alert(e.message || '保存权限矩阵失败');
    }
  };

  const addOrgNode = async (parentId: string) => {
    if (!canUpdatePermission) {
      alert('当前账号没有组织维护权限');
      return;
    }
    const name = prompt('请输入新部门/标段名称');
    if (!name) return;
    const insert = (nodes: OrgNode[]): OrgNode[] =>
      nodes.map((n) => {
        if (n.id === parentId) {
          return { ...n, children: [...(n.children || []), { id: `o${Date.now()}`, name }] };
        }
        if (n.children) return { ...n, children: insert(n.children) };
        return n;
      });
    const next = insert(org);
    try {
      await saveOrg(next);
      setOrg(next);
    } catch (e: any) {
      alert(e.message || '保存失败');
    }
  };

  const removeOrgNode = async (targetId: string) => {
    if (!canUpdatePermission) {
      alert('当前账号没有组织维护权限');
      return;
    }
    if (!confirm('确定删除该节点？')) return;
    const remove = (nodes: OrgNode[]): OrgNode[] =>
      nodes
        .filter((n) => n.id !== targetId)
        .map((n) => (n.children ? { ...n, children: remove(n.children) } : n));
    const next = remove(org);
    try {
      await saveOrg(next);
      setOrg(next);
    } catch (e: any) {
      alert(e.message || '保存失败');
    }
  };

  return (
    <Layout>
      <div className="h-[calc(100dvh-44px)] bg-bg-primary flex text-text-primary overflow-hidden">
      {/* Left - Org Tree */}
      <aside className="w-72 bg-bg-panel/80 border-r border-border-default flex flex-col">
        <div className="p-3 border-b border-border-default">
          <h2 className="text-[11px] font-bold text-text-primary flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-teal-primary" />
            组织架构
          </h2>
          <p className="text-[10px] text-text-muted mt-1">点击节点筛选右侧数据</p>
        </div>
        <div className="flex-1 overflow-y-auto p-3">
          <OrgTree
            nodes={org}
            expanded={expanded}
            toggle={toggleExpanded}
            selectedId={selectedOrgId}
            onSelect={setSelectedOrgId}
          />
        </div>
      </aside>

      {/* Right - Main Content */}
      <main className="flex-1 flex flex-col min-w-0">
        {/* Header Tabs */}
        <div className="h-11 px-3 border-b border-border-default flex items-center justify-between bg-bg-secondary/95">
          <div className="flex items-center gap-1">
            {[
              { id: 'people', label: '人员库', icon: Users },
              { id: 'matrix', label: '权限矩阵', icon: Shield },
              { id: 'org', label: '组织维护', icon: GitBranch },
            ].map((t) => (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id as any)}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg text-[11px] font-medium transition-all ${
                  activeTab === t.id
                    ? 'bg-teal-primary/10 text-teal-primary border border-teal-primary/20'
                    : 'text-text-secondary hover:text-text-primary hover:bg-bg-surface'
                }`}
              >
                <t.icon className="w-4 h-4" />
                {t.label}
              </button>
            ))}
          </div>
          {loading && <span className="text-[10px] text-text-muted">加载中...</span>}
        </div>

        {/* Tab Content */}
        <div className="flex-1 overflow-auto p-3">
          <div className="mb-3 flex items-center gap-3 rounded-lg border border-border-default bg-bg-panel px-3 py-2 text-[10px] text-text-secondary">
            <span className="shrink-0 text-text-primary">{permission.levelName}</span>
            <span className="min-w-0 flex-1 truncate">{permission.dataScope}</span>
            <span className="hidden md:inline shrink-0">{permissionCodes.join(' / ') || '无权限码'}</span>
          </div>
          {activeTab === 'people' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="搜索姓名、角色、部门..."
                    className="w-full bg-bg-panel border border-border-default rounded-lg pl-10 pr-4 py-2 text-[11px] text-text-primary placeholder-text-muted focus:outline-none focus:border-teal-primary/50"
                  />
                </div>
                <button
                  disabled={!canAddPeople}
                  onClick={() => { setEditingPerson(null); setShowPersonForm(true); }}
                  className="px-3 py-2 bg-teal-primary hover:bg-teal-primary/80 disabled:opacity-50 disabled:cursor-not-allowed text-text-primary rounded-lg text-[11px] font-medium flex items-center gap-2 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  新增人员
                </button>
              </div>

              <div className="bg-bg-panel border border-border-default rounded-lg overflow-hidden">
                <table className="w-full text-[11px] text-left">
                  <thead className="bg-bg-surface/50 text-text-secondary text-[10px] uppercase">
                    <tr>
                      <th className="px-3 py-2">姓名</th>
                      <th className="px-3 py-2">角色</th>
                      <th className="px-3 py-2">部门</th>
                      <th className="px-3 py-2">状态</th>
                      <th className="px-3 py-2 text-right">操作</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-default">
                    {filteredPeople.map((p) => (
                      <tr key={p.id} className="hover:bg-bg-surface/30 transition-colors">
                        <td className="px-3 py-2 text-text-primary font-medium">{p.name}</td>
                        <td className="px-3 py-2 text-text-secondary">{p.role}</td>
                        <td className="px-3 py-2 text-text-secondary">{p.dept}</td>
                        <td className="px-3 py-2">
                          <span className={`text-[10px] px-2 py-0.5 rounded-full border ${
                            p.status === 'active'
                              ? 'bg-teal-primary/10 text-teal-primary border-teal-primary/20'
                              : 'bg-bg-surface text-text-secondary border-border-default/70'
                          }`}>
                            {p.status === 'active' ? '在职' : '停用'}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              disabled={!canAddPeople}
                              onClick={() => { setEditingPerson(p); setShowPersonForm(true); }}
                              className="p-1.5 hover:bg-bg-surface disabled:opacity-40 disabled:cursor-not-allowed rounded text-text-secondary hover:text-text-primary transition-colors"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              disabled={!canDeletePeople}
                              onClick={() => handleDeletePerson(p.id)}
                              className="p-1.5 hover:bg-red-danger/20 disabled:opacity-40 disabled:cursor-not-allowed rounded text-text-secondary hover:text-red-danger transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {filteredPeople.length === 0 && !loading && (
                  <div className="p-8 text-center text-text-muted text-[11px]">未找到匹配人员</div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'matrix' && Object.keys(matrix).length > 0 && (
            <div className="bg-bg-panel border border-border-default rounded-lg overflow-hidden overflow-x-auto">
              <table className="w-full text-[10px] text-left min-w-[1280px]">
                <thead className="bg-bg-surface/50 text-text-secondary">
                  <tr>
                    <th className="px-3 py-2 sticky left-0 bg-bg-surface/50 backdrop-blur">角色 / 功能</th>
                    {MODULES.map((m) => (
                      <th key={m} className="px-3 py-2 text-center">{m}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-default">
                  {ROLES.map((role) => (
                    <tr key={role} className="hover:bg-bg-surface/20">
                      <td className="px-3 py-2 text-text-primary font-medium sticky left-0 bg-bg-panel/80 backdrop-blur">{role}</td>
                      {MODULES.map((_, idx) => (
                        <td key={idx} className="px-3 py-2 align-top">
                          <div className="grid grid-cols-2 gap-1.5">
                            {ACTIONS.map((action) => (
                              <label key={action.key} className="flex items-center gap-1 text-[10px] text-text-muted cursor-pointer">
                                <input
                                  type="checkbox"
                                  disabled={!canUpdatePermission}
                                  checked={Boolean(matrix[role]?.[idx]?.[action.key])}
                                  onChange={() => toggleMatrix(role, idx, action.key)}
                                  className={action.className}
                                />
                                {action.label}
                              </label>
                            ))}
                          </div>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {false && activeTab === 'matrix' && Object.keys(matrix).length > 0 && (
            <div className="bg-bg-panel border border-border-default rounded-lg overflow-hidden overflow-x-auto">
              <table className="w-full text-[10px] text-left min-w-[800px]">
                <thead className="bg-bg-surface/50 text-text-secondary">
                  <tr>
                    <th className="px-3 py-2 sticky left-0 bg-bg-surface/50 backdrop-blur">角色 \ 模块</th>
                    {MODULES.map((m) => (
                      <th key={m} className="px-3 py-2 text-center">{m}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-default">
                  {ROLES.map((role) => (
                    <tr key={role} className="hover:bg-bg-surface/20">
                      <td className="px-3 py-2 text-text-primary font-medium sticky left-0 bg-bg-panel/80 backdrop-blur">{role}</td>
                      {MODULES.map((_, idx) => (
                        <td key={idx} className="px-3 py-2">
                          <div className="flex flex-col items-center gap-1.5">
                            <label className="flex items-center gap-1 text-[10px] text-text-muted cursor-pointer">
                              <input
                                type="checkbox"
                                disabled={!canUpdatePermission}
                                checked={matrix[role]?.[idx]?.view || false}
                                onChange={() => toggleMatrix(role, idx, 'view')}
                                className="accent-teal-primary"
                              />
                              查看
                            </label>
                            <label className="flex items-center gap-1 text-[10px] text-text-muted cursor-pointer">
                              <input
                                type="checkbox"
                                disabled={!canUpdatePermission}
                                checked={matrix[role]?.[idx]?.edit || false}
                                onChange={() => toggleMatrix(role, idx, 'edit')}
                                className="accent-cyan-info"
                              />
                              编辑
                            </label>
                            <label className="flex items-center gap-1 text-[10px] text-text-muted cursor-pointer">
                              <input
                                type="checkbox"
                                disabled={!canUpdatePermission}
                                checked={matrix[role]?.[idx]?.delete || false}
                                onChange={() => toggleMatrix(role, idx, 'delete')}
                                className="accent-red-danger"
                              />
                              删除
                            </label>
                          </div>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'org' && (
            <div className="space-y-3 max-w-xl">
              <div className="p-3 bg-bg-panel border border-border-default rounded-lg">
                <h3 className="text-[11px] font-medium text-text-primary mb-2">组织层级维护</h3>
                <OrgTree
                  nodes={org}
                  expanded={expanded}
                  toggle={toggleExpanded}
                  selectedId={selectedOrgId}
                  onSelect={setSelectedOrgId}
                />
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => addOrgNode(selectedOrgId || 'o1')}
                  disabled={!canUpdatePermission}
                  className="px-3 py-2 bg-teal-primary hover:bg-teal-primary/80 disabled:opacity-50 disabled:cursor-not-allowed text-text-primary rounded-lg text-[11px] font-medium flex items-center gap-2 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  添加子节点
                </button>
                <button
                  onClick={() => selectedOrgId && removeOrgNode(selectedOrgId)}
                  disabled={!canUpdatePermission || !selectedOrgId || selectedOrgId === 'o1'}
                  className="px-3 py-2 bg-bg-surface hover:bg-bg-surface disabled:opacity-50 disabled:cursor-not-allowed text-text-secondary rounded-lg text-[11px] font-medium flex items-center gap-2 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  删除选中节点
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Person Form Modal */}
      <AnimatePresence>
        {showPersonForm && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-bg-primary/70 backdrop-blur-sm flex items-center justify-center p-3"
            onClick={() => setShowPersonForm(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-bg-panel border border-border-default rounded-lg p-3 shadow-2xl"
            >
              <h3 className="text-[11px] font-semibold text-text-primary mb-2">
                {editingPerson ? '编辑人员' : '新增人员'}
              </h3>
              <form onSubmit={handleSavePerson} className="space-y-3">
                <div>
                  <label className="block text-[10px] text-text-muted mb-1">姓名</label>
                  <input
                    name="name"
                    defaultValue={editingPerson?.name || ''}
                    required
                    className="w-full bg-bg-surface border border-border-default/70 rounded-lg px-3 py-2 text-[11px] text-text-primary focus:outline-none focus:border-teal-primary/50"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-text-muted mb-1">角色</label>
                  <select
                    name="role"
                    defaultValue={editingPerson?.role || ROLES[0]}
                    className="w-full bg-bg-surface border border-border-default/70 rounded-lg px-3 py-2 text-[11px] text-text-primary focus:outline-none focus:border-teal-primary/50"
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] text-text-muted mb-1">部门</label>
                  <input
                    name="dept"
                    defaultValue={editingPerson?.dept || ''}
                    required
                    className="w-full bg-bg-surface border border-border-default/70 rounded-lg px-3 py-2 text-[11px] text-text-primary focus:outline-none focus:border-teal-primary/50"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-text-muted mb-1">状态</label>
                  <select
                    name="status"
                    defaultValue={editingPerson?.status || 'active'}
                    className="w-full bg-bg-surface border border-border-default/70 rounded-lg px-3 py-2 text-[11px] text-text-primary focus:outline-none focus:border-teal-primary/50"
                  >
                    <option value="active">在职</option>
                    <option value="inactive">停用</option>
                  </select>
                </div>
                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowPersonForm(false)}
                    className="px-3 py-1.5 rounded-lg text-[11px] text-text-secondary hover:text-text-primary hover:bg-bg-surface transition-colors"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-2 bg-teal-primary hover:bg-teal-primary/80 text-text-primary rounded-lg text-[11px] font-medium flex items-center gap-2 transition-colors"
                  >
                    <Save className="w-4 h-4" />
                    保存
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
    </Layout>
  );
};

