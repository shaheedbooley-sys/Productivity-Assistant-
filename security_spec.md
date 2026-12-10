# WorkWise AI Security Specification

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`/tasks/{taskId}`, `/activities/{activityId}`) strictly belongs to `userId == request.auth.uid`, and `request.auth.token.email_verified == true` is required for all reads and writes.
2. `ownerId` in every document MUST equal both `request.auth.uid` and the `{userId}` path parameter, and is immutable on update.
3. All `createdAt` and `updatedAt` timestamps MUST equal `request.time` on creation, `createdAt` is immutable on update, and `updatedAt` MUST equal `request.time` on update.
4. No arbitrary shadow fields are permitted: `create` enforces `hasAll` + `hasOnly`, and `update` enforces action-scoped `affectedKeys().hasOnly(...)`.
5. All string fields enforce bounded `.size()` limits, and path IDs enforce `^[a-zA-Z0-9_\-]+$` with max length 128.
6. Collection `list` queries on `/tasks` and `/activities` explicitly check `resource.data.ownerId == request.auth.uid` in addition to `request.auth.uid == userId`.

## 2. Dirty Dozen Adversarial Payloads
1. Cross-user read/write on `/users/{otherUid}/tasks/{taskId}` -> `PERMISSION_DENIED`
2. Unverified email account attempting task creation -> `PERMISSION_DENIED`
3. Identity spoofing (`ownerId` != `request.auth.uid`) -> `PERMISSION_DENIED`
4. Shadow field injection (`{ isAdmin: true }` or `{ role: "admin" }`) on create/update -> `PERMISSION_DENIED`
5. Client-forged `createdAt` or `updatedAt` timestamp != `request.time` -> `PERMISSION_DENIED`
6. Mutating immutable `ownerId` or `createdAt` during task update -> `PERMISSION_DENIED`
7. Oversized `title` (>160 chars) or `description` (>800 chars) denial-of-wallet payload -> `PERMISSION_DENIED`
8. Invalid enum value for `priority` (`"critical"`) or `defaultEmailTone` (`"Aggressive"`) -> `PERMISSION_DENIED`
9. Out-of-bounds `estimatedMinutes` (0 or >1440) or wrong type -> `PERMISSION_DENIED`
10. Invalid path ID (`taskId` with spaces/special chars or >128 chars) -> `PERMISSION_DENIED`
11. Unauthenticated `list` or `get` on `/users/{userId}` -> `PERMISSION_DENIED`
12. Modifying `activities` after creation (activity entries are append-only/deletable, never mutable) -> `PERMISSION_DENIED`
