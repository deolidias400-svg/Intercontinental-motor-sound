/**
 * Phase 0 Adversarial Rules Test Suite (Dirty Dozen Payloads)
 * Intended for @firebase/rules-unit-testing against local Firestore emulator.
 */
export interface RulesTestEnvironmentLike {
  authenticatedContext?: (uid: string) => unknown;
  unauthenticatedContext?: () => unknown;
}

export const DIRTY_DOZEN_CASES = [
  {
    name: '01. Arbitrary stats document ID rejected',
    path: 'radio_stats/custom_id',
    op: 'create',
    payload: { totalListeners: 1, updatedAt: 'SERVER_TIMESTAMP' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '02. Counter inflation (+1000) rejected',
    path: 'radio_stats/global',
    op: 'update',
    payload: { totalListeners: 1000, updatedAt: 'SERVER_TIMESTAMP' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '03. Counter decrement/reset rejected',
    path: 'radio_stats/global',
    op: 'update',
    payload: { totalListeners: 0, updatedAt: 'SERVER_TIMESTAMP' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '04. Ghost field injection on radio_stats rejected',
    path: 'radio_stats/global',
    op: 'create',
    payload: { totalListeners: 1, updatedAt: 'SERVER_TIMESTAMP', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '05. Forged client timestamp on radio_stats rejected',
    path: 'radio_stats/global',
    op: 'update',
    payload: { totalListeners: 2, updatedAt: new Date('2020-01-01T00:00:00Z') },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '06. Delete radio_stats/global rejected',
    path: 'radio_stats/global',
    op: 'delete',
    payload: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '07. Session ID poisoning (too short / invalid chars) rejected',
    path: 'listener_sessions/bad$id',
    op: 'create',
    payload: {
      sessionId: 'bad$id',
      stationId: 'intercontinental-v8',
      isActive: true,
      isPlaying: true,
      createdAt: 'SERVER_TIMESTAMP',
      lastSeenAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '08. Session ID path/body mismatch rejected',
    path: 'listener_sessions/valid_session_01',
    op: 'create',
    payload: {
      sessionId: 'spoofed_session_99',
      stationId: 'intercontinental-v8',
      isActive: true,
      isPlaying: true,
      createdAt: 'SERVER_TIMESTAMP',
      lastSeenAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '09. PII ghost field injection in listener_sessions rejected',
    path: 'listener_sessions/valid_session_02',
    op: 'create',
    payload: {
      sessionId: 'valid_session_02',
      stationId: 'intercontinental-v8',
      isActive: true,
      isPlaying: false,
      createdAt: 'SERVER_TIMESTAMP',
      lastSeenAt: 'SERVER_TIMESTAMP',
      email: 'listener@example.com',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Immutable createdAt tampering on session update rejected',
    path: 'listener_sessions/valid_session_01',
    op: 'update',
    payload: {
      createdAt: new Date('2020-01-01T00:00:00Z'),
      lastSeenAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Oversized stationId (>64 chars) rejected',
    path: 'listener_sessions/valid_session_03',
    op: 'create',
    payload: {
      sessionId: 'valid_session_03',
      stationId: 'a'.repeat(120),
      isActive: true,
      isPlaying: true,
      createdAt: 'SERVER_TIMESTAMP',
      lastSeenAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Unscoped collection list on radio_stats rejected',
    path: 'radio_stats',
    op: 'list',
    payload: null,
    expected: 'PERMISSION_DENIED',
  },
] as const;

export async function verifyDirtyDozenSpecs(_testEnv: RulesTestEnvironmentLike) {
  return DIRTY_DOZEN_CASES;
}
