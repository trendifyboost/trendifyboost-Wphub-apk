/**
 * Firestore Security Rules Specification Test Harness
 * Verifies the 12 adversarial "Dirty Dozen" payloads against firestore.rules
 * when executed with the Firebase Emulator Suite (@firebase/rules-unit-testing).
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; emailVerified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated child read',
    operation: 'get',
    path: '/users/parentA/children/child1',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-tenant PII read',
    operation: 'get',
    path: '/users/parentA/private/profile',
    auth: { uid: 'parentB', emailVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Unverified email parent create',
    operation: 'create',
    path: '/users/parentA',
    auth: { uid: 'parentA', emailVerified: false },
    payload: { uid: 'parentA', displayName: 'Parent A' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Identity spoofing via ownerId mismatch',
    operation: 'create',
    path: '/users/parentA/children/child1',
    auth: { uid: 'parentA', emailVerified: true },
    payload: { id: 'child1', ownerId: 'parentB', name: 'Spoof' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow field injection (isAdmin)',
    operation: 'create',
    path: '/users/parentA',
    auth: { uid: 'parentA', emailVerified: true },
    payload: { uid: 'parentA', displayName: 'Parent A', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'ID poisoning with invalid characters',
    operation: 'create',
    path: '/users/parentA/children/bad$id!!',
    auth: { uid: 'parentA', emailVerified: true },
    payload: { id: 'bad$id!!', ownerId: 'parentA', name: 'Child' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Orphaned child create without Master Gate user doc',
    operation: 'create',
    path: '/users/orphanUser/children/child1',
    auth: { uid: 'orphanUser', emailVerified: true },
    payload: { id: 'child1', ownerId: 'orphanUser', name: 'Child' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Immutable ownerId mutation on update',
    operation: 'update',
    path: '/users/parentA/children/child1',
    auth: { uid: 'parentA', emailVerified: true },
    payload: { ownerId: 'parentB' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Client-forged createdAt timestamp',
    operation: 'create',
    path: '/users/parentA/children/child1',
    auth: { uid: 'parentA', emailVerified: true },
    payload: { id: 'child1', ownerId: 'parentA', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Value poisoning on dailyLimitMinutes',
    operation: 'update',
    path: '/users/parentA/children/child1',
    auth: { uid: 'parentA', emailVerified: true },
    payload: { dailyLimitMinutes: 999999 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Oversized string payload DoS',
    operation: 'create',
    path: '/users/parentA/children/child1',
    auth: { uid: 'parentA', emailVerified: true },
    payload: { id: 'child1', ownerId: 'parentA', name: 'A'.repeat(10000) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Unauthorized cross-tenant list scraping',
    operation: 'list',
    path: '/users/parentA/children',
    auth: { uid: 'parentB', emailVerified: true },
    expected: 'PERMISSION_DENIED',
  },
];
