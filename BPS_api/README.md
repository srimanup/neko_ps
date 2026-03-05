# BPS — Snapchat-style live location sharing API

MongoDB + Express backend for a map-style live location sharing tool (auth, friends, location privacy, presence).

## Setup

1. Copy `.env.example` to `.env` and set `MONGODB_URI`, `JWT_ACCESS_SECRET`, and `JWT_REFRESH_SECRET`.
2. Install and run:

```bash
npm install
npm run dev
```

Default port: `3000`. Health check: `GET /health`.

## Auth

- **POST /api/auth/register** — Body: `{ username, email, password [, displayName] }`. Returns `user`, `accessToken`, `refreshToken`, `expiresIn`.
- **POST /api/auth/login** — Body: `{ email, password }`. Returns same as register.
- **POST /api/auth/refresh** — Body: `{ refreshToken }`. Returns new `accessToken`, `expiresIn`.
- **POST /api/auth/logout** — Auth required. Body: `{ refreshToken }` to invalidate that session.
- **POST /api/auth/logout-all** — Auth required. Invalidates all sessions for the user.
- **GET /api/auth/me** — Auth required. Returns current user.

Use the access token in the header: `Authorization: Bearer <accessToken>`.

## User profile

- **GET /api/users/search?q=** — Search users by username, displayName, or email (min 2 chars).
- **GET /api/users/:userId** — Public profile + `isFriend`.
- **PATCH /api/users/:userId** — Update own profile. Body: `{ displayName?, avatar? }`. Only for your own `:userId`.
- **DELETE /api/users/:userId** — Delete own account. Only for your own `:userId`.

## Friends

- **POST /api/friends/request/:userId** — Send friend request.
- **POST /api/friends/accept/:userId** — Accept incoming request.
- **POST /api/friends/reject/:userId** — Reject incoming request.
- **DELETE /api/friends/remove/:userId** — Remove friend (and from selected sharing if any).
- **GET /api/friends/list** — List friends.
- **GET /api/friends/requests/incoming** — Incoming friend requests.
- **GET /api/friends/requests/outgoing** — Outgoing friend requests.

## Location privacy

- **GET /api/location/privacy** — Current user’s `locationSharing` (mode + selectedUsers).
- **PATCH /api/location/privacy/mode** — Body: `{ mode }` — `everyone` | `friends` | `selected` | `ghost`.
- **PATCH /api/location/privacy/selected** — Body: `{ userIds: string[] }` — add friends to “selected” (for mode `selected`).
- **DELETE /api/location/privacy/selected/:userId** — Remove user from selected.

## Map / location (non-live)

- **GET /api/location/friends** — Friends whose location you can see, with `lastKnownLocation` and `lastSeen`.
- **GET /api/location/:userId/last-known** — One friend’s last-known location (respects their privacy mode).
- **POST /api/location/heartbeat** — Body: `{ lat, lng }` (numbers). Updates your last-known location and `lastSeen`.

## Presence

- **GET /api/presence/friends** — `lastSeen` for all friends.
- **GET /api/presence/:userId** — `lastSeen` for one friend (must be friends).

## Schema notes

- **User**: `username`, `email`, `passwordHash`, `displayName`, `avatar`, `friends`, `friendRequests.incoming/outgoing`, `locationSharing.mode` and `locationSharing.selectedUsers`, `lastKnownLocation` (lat, lng, updatedAt), `lastSeen`, `createdAt`.
- **Session**: `user`, `refreshToken`, `userAgent`, `ip`, `expiresAt`, `createdAt` (for refresh tokens).

All protected routes require `Authorization: Bearer <accessToken>`.
