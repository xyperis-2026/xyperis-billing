# Security Specification & Red-Team Checklist (Xyperis Billing Software)

## Data Invariants
1. Every `/users/{userId}` document ID must match `^[a-zA-Z0-9_\-]+$` (max 128 chars) and equal `incoming().uid == request.auth.uid` on creation.
2. No non-admin user may self-assign `super_admin` or `finance_manager` on creation; only the verified primary admin (`xyperistech@gmail.com` with `email_verified == true`) creates their profile with `role == 'super_admin'`.
3. Non-admin owners may only update `name`, `department`, and `updatedAt` on their own profile; `uid`, `role`, and `createdAt` are immutable to them.
4. Only a verified Super Admin (`isAdmin()`) may list `/users` or change another user's `role`.
5. PII (`email`) is strictly isolated in `/users/{userId}/private/contact`, readable only by the owner or a verified Super Admin, and must match `request.auth.token.email` on write.
6. All `createdAt` / `updatedAt` fields must equal `request.time`.
7. Unknown/shadow fields are rejected via `hasAll` + `hasOnly` on create and `affectedKeys().hasOnly(...)` on update.

## Dirty Dozen Adversarial Payloads (must return `PERMISSION_DENIED`)
1. **Self-promoted admin on signup**: `POST /users/{attackerUid}` with `{ uid: attackerUid, name: "Attacker", role: "super_admin", department: "Sales", createdAt: serverTime, updatedAt: serverTime }`.
2. **Identity spoofing**: `POST /users/{victimUid}` by `attackerUid` with `{ uid: victimUid, ... }`.
3. **Shadow field injection**: `POST /users/{attackerUid}` including extra `{ isVerified: true }`.
4. **Role escalation via update**: Owner updates `/users/{uid}` changing `role` to `"super_admin"`.
5. **Email spoofing for primary admin**: Unverified user with `email: "xyperistech@gmail.com"`, `email_verified: false` tries to create `role: "super_admin"` or list `/users`.
6. **Blanket user list scrape**: Standard `sales_executive` calls `getDocs(collection(db, "users"))`.
7. **PII cross-user read**: Standard user calls `getDoc(doc(db, "users", victimUid, "private", "contact"))`.
8. **Fake timestamp**: Client passes `createdAt: Timestamp(2020-01-01)` instead of `serverTimestamp()`.
9. **Immutable field overwrite**: Owner updates `/users/{uid}` modifying `createdAt` or `uid`.
10. **Oversized string poisoning**: Client writes `name` with 500 characters (`> 120`).
11. **ID poisoning**: Client writes to `/users/bad$id!@#` or >128 char ID.
12. **Arbitrary subcollection write**: Client writes to `/users/{uid}/private/secret` (docId != `'contact'`).
