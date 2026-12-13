# Security Specification — Лента (Firestore Security Rules)

## 1. Data Invariants
1. **PII Isolation**: User documents at `/users/{userId}` contain `email` and are strictly readable/writable only by `request.auth.uid == userId`; `list` is always denied.
2. **Timeline Ownership & Privacy**: Only verified authenticated users may create timelines, and `ownerId` must equal `request.auth.uid` and remain immutable. Public and unlisted timelines can be read by link (`get`); `list` only returns `privacy == 'public'` or documents where `ownerId == request.auth.uid`.
3. **Master Gate for Stories**: Every story in `/timelines/{timelineId}/stories/{storyId}` requires its parent `/timelines/{timelineId}` to exist. Creating/updating/deleting stories is permitted only for the parent timeline's owner OR a verified member of `/timelines/{timelineId}/editors/{request.auth.uid}` when `groupEditEnabled == true`.
4. **Group Editor Join Integrity**: A verified user can add themselves to `/timelines/{timelineId}/editors/{editorUid}` (`editorUid == request.auth.uid`) ONLY when the parent timeline has `groupEditEnabled == true` and `incoming().joinedWithCode == parent.groupEditCode`. Only the timeline owner (or the editor leaving) may delete the membership.
5. **Temporal Integrity & Strict Schema**: `createdAt` / `joinedAt` and `updatedAt` must strictly equal `request.time`. All strings and arrays have bounded sizes, and all document IDs match `^[a-zA-Z0-9_\-]+$`.

## 2. The "Dirty Dozen" Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Create Timeline**: `POST /timelines/tl1` with `auth = null`.
2. **Unverified Email Write**: Authenticated user with `email_verified = false` attempts to create a timeline.
3. **Identity Spoofing on Timeline**: User A sets `ownerId: "userB"` when creating `/timelines/tl1`.
4. **Shadow Field Injection on Timeline**: Owner updates timeline including ghost field `isAdmin: true`.
5. **Owner Transfer Attack**: Owner attempts to change `ownerId` on update.
6. **PII Blanket Read**: User B attempts `get` on `/users/userA` or `list` on `/users`.
7. **Unauthorized Private Timeline Read**: User B attempts `get` on User A's `privacy: 'private'` timeline.
8. **Orphan Story Create**: User A attempts to create `/timelines/nonexistent/stories/s1`.
9. **Unauthorized Story Create (Wrong Group Code)**: User B tries to write to `/timelines/tl1/stories/s1` without being owner or listed in `editors`.
10. **Group Edit Code Brute/Bypass**: User B tries to create `/timelines/tl1/editors/userB` with wrong `joinedWithCode` or when `groupEditEnabled == false`.
11. **Value Poisoning / Oversized String**: Owner updates story with `title` length > 200 or `tags` array size > 15.
12. **Client-Forged Timestamp**: Owner creates/updates story with `updatedAt` != `request.time` (e.g., past timestamp).
