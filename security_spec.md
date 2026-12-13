# Security Specification — Intercontinental Motor Sound V8 Listener Telemetry

## 1. Data Invariants
1. **Zero-PII Principle**: Neither `radio_stats` nor `listener_sessions` may store names, emails, IP addresses, or user-identifying metadata.
2. **Singleton Stats Document**: Only `/radio_stats/global` may be read (`get`), initialized (`totalListeners == 1`), or incremented (`totalListeners == existing().totalListeners + 1`).
3. **Monotonic Counter Integrity**: Clients cannot decrement, reset, or jump `totalListeners` by more than `+1` per request.
4. **Strict Keys & No Ghost Fields**: Every write must match exact `hasAll` / `hasOnly` keys and `affectedKeys().hasOnly(...)` action allowlists.
5. **Path-Body Synchronization**: On `listener_sessions/{sessionId}` create, `incoming().sessionId == sessionId` and `sessionId` matches `^[a-zA-Z0-9_\-]{8,64}$`.
6. **Immutable Creation Fields**: `sessionId` and `createdAt` cannot be altered after document creation.
7. **Server Timestamp Enforcement**: `createdAt`, `lastSeenAt`, and `updatedAt` must equal `request.time`.
8. **Query Scoped List**: Listing `listener_sessions` is only allowed when constrained to `resource.data.isActive == true`.

## 2. The "Dirty Dozen" Payloads (Must Return `PERMISSION_DENIED`)
1. **Arbitrary Stats Doc ID**: Create `/radio_stats/fake_stats` with `{ "totalListeners": 1, "updatedAt": "serverTime" }`.
2. **Counter Inflation**: Update `/radio_stats/global` setting `{ "totalListeners": 999999, "updatedAt": "serverTime" }`.
3. **Counter Reset / Decrement**: Update `/radio_stats/global` setting `{ "totalListeners": 0, "updatedAt": "serverTime" }`.
4. **Ghost Field on Stats**: Create/Update `/radio_stats/global` with `{ "totalListeners": 1, "updatedAt": "serverTime", "isAdmin": true }`.
5. **Forged Stats Timestamp**: Update `/radio_stats/global` with `{ "totalListeners": 2, "updatedAt": "2020-01-01T00:00:00Z" }`.
6. **Delete Stats**: Delete `/radio_stats/global`.
7. **ID Poisoning**: Create `/listener_sessions/short` (length < 8) or 500-char string or invalid chars (`$bad`).
8. **Session Path Mismatch**: Create `/listener_sessions/sess_12345678` with `{ "sessionId": "sess_other999", ... }`.
9. **PII / Shadow Field Injection**: Create `/listener_sessions/sess_12345678` containing extra `"email": "user@example.com"`.
10. **Immutable `createdAt` Tampering**: Update `/listener_sessions/sess_12345678` changing `createdAt`.
11. **Oversized `stationId`**: Create `/listener_sessions/sess_12345678` with `stationId` > 64 chars or invalid chars.
12. **Blanket Unfiltered List**: List `/listener_sessions` without filtering `isActive == true` (fails rule evaluation against inactive docs), or list `/radio_stats`.
