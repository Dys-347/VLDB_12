import request from './request';

export interface Person {
  id: string;
  name: string;
  role: string;
  dept: string;
  status: 'active' | 'inactive';
}

export interface OrgNode {
  id: string;
  name: string;
  children?: OrgNode[];
}

export interface MatrixCell {
  view: boolean;
  edit: boolean;
  delete: boolean;
  export?: boolean;
  approve?: boolean;
  push?: boolean;
}

export const fetchPeople = () =>
  request.get('/permission/people') as Promise<{ code: number; message: string; data: Person[] }>;

export const savePerson = (person: Person) =>
  request.post('/permission/people', person) as Promise<{ code: number; message: string; data: null }>;

export const deletePerson = (id: string) =>
  request.delete(`/permission/people/${id}`) as Promise<{ code: number; message: string; data: null }>;

export const fetchOrg = () =>
  request.get('/permission/org') as Promise<{ code: number; message: string; data: OrgNode[] }>;

export const saveOrg = (org: OrgNode[]) =>
  request.post('/permission/org', org) as Promise<{ code: number; message: string; data: null }>;

export const fetchMatrix = () =>
  request.get('/permission/matrix') as Promise<{ code: number; message: string; data: Record<string, MatrixCell[]> }>;

export const saveMatrix = (matrix: Record<string, MatrixCell[]>) =>
  request.post('/permission/matrix', matrix) as Promise<{ code: number; message: string; data: null }>;
