import { MOCK_PERMISSIONS } from './constants';
import type { PileNode, UserPermission } from './types';

export const getPermissionByCodes = (codes: string[]): UserPermission => {
  const base = MOCK_PERMISSIONS[2];
  if (codes.includes('user:list') && codes.includes('user:add') && codes.includes('user:delete')) {
    return MOCK_PERMISSIONS[0];
  }
  if (codes.includes('user:list') && codes.includes('user:add')) {
    return MOCK_PERMISSIONS[1];
  }
  return base;
};

const filterNodeByPermission = (node: PileNode, permission: UserPermission): PileNode | null => {
  if (permission.level !== 1 && node.type === 'section' && !permission.accessibleSections.includes(node.id)) {
    return null;
  }

  let nextChildren = node.children;
  if (nextChildren) {
    if (permission.scopeLevel === 'SECTION' && node.type === 'section' && permission.accessiblePiles) {
      nextChildren = nextChildren.filter(
        (child) => child.type !== 'pile' || permission.accessiblePiles?.includes(child.id)
      );
    }

    nextChildren = nextChildren
      .map((child) => filterNodeByPermission(child, permission))
      .filter((child): child is PileNode => child !== null);
  }

  return {
    ...node,
    children: nextChildren,
  };
};

export const filterTreeByPermission = (nodes: PileNode[], permission: UserPermission): PileNode[] =>
  nodes
    .map((node) => filterNodeByPermission(node, permission))
    .filter((node): node is PileNode => node !== null);
