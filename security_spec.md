# Security Specification — Veloce Parcel Tracker

## Data Invariants
1. Every shipment and notification belongs strictly to a verified user under `/users/{userId}/shipments/{shipmentId}` and `/users/{userId}/notifications/{notificationId}`.
2. `ownerId` must equal `userId` and `request.auth.uid`, and is immutable after creation.
3. `createdAt` and `updatedAt` must equal `request.time` on creation; `createdAt` is immutable on update and `updatedAt` must equal `request.time`.
4. All document IDs (`userId`, `shipmentId`, `notificationId`) must match `^[a-zA-Z0-9_-]+$` and be <= 128 chars.
5. Once a shipment reaches terminal status `'delivered'`, status transitions are locked.
6. All strings and arrays have strict upper size bounds; coordinates and progress numbers are strictly bounded.
7. No ghost fields allowed (`keys().hasOnly(...)` on create, `affectedKeys().hasOnly(...)` on update).

## Dirty Dozen Adversarial Payloads
1. Unauthenticated read/write to `/users/u1/shipments/s1` -> PERMISSION_DENIED
2. Cross-user read/write by `u2` to `/users/u1/shipments/s1` -> PERMISSION_DENIED
3. Unverified email user writing `/users/u1/shipments/s1` -> PERMISSION_DENIED
4. Spoofed `ownerId: "u2"` when creating `/users/u1/shipments/s1` as `u1` -> PERMISSION_DENIED
5. Ghost field `isAdmin: true` in shipment creation payload -> PERMISSION_DENIED
6. Client-forged `createdAt` timestamp not equal to `request.time` -> PERMISSION_DENIED
7. Oversized `trackingCode` (> 64 chars) or `events` (> 20 items) -> PERMISSION_DENIED
8. Invalid `status: "hacked"` outside allowed enum -> PERMISSION_DENIED
9. Mutating `ownerId` or `createdAt` during shipment update -> PERMISSION_DENIED
10. Reverting a `'delivered'` shipment back to `'in_transit'` -> PERMISSION_DENIED
11. Resource-poisoned document ID containing `/` or > 128 chars -> PERMISSION_DENIED
12. Unbounded `list` query by non-owner on `/users/u1/shipments` -> PERMISSION_DENIED
