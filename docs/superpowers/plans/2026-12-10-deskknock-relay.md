# DeskKnock Relay Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Teammates on different office networks (or at home) can see and knock each other through an end-to-end-encrypted internet relay, while same-network teammates keep the direct LAN path.

**Architecture:** A Cloudflare Worker + Durable Object room in `relay/` forwards opaque envelopes between peers of one team. In the app, a `RelayTransport` speaks to it with the same event surface as the LAN `Transport`, and a `Router` merges both so the engine, registry and UI see one peer list. A bundled, gitignored `team.json` carries the relay URL and team secret.

**Tech Stack:** existing Electron 33 / TS / Vitest / `ws`; Cloudflare Workers + Durable Objects (WebSocket hibernation), `wrangler`, `@cloudflare/vitest-pool-workers`; Node `crypto` (app) and Web Crypto (worker).

**Spec:** `docs/superpowers/specs/2026-12-10-deskknock-relay-design.md`

## Global Constraints

- LAN path unchanged and preferred; relay only when no direct connection to that peer.
- A peer is online if reachable by either path; one registry entry per peerId; no offline/online flicker when paths switch.
- Relay never sees the team secret or plaintext; relay stores nothing.
- Envelope limit **256 KB**; max **50** connections per room; relay stamps `from` from the registered connection; same peerId re-registering replaces the old connection (no `leave` emitted for the replaced one).
- Client reconnect backoff **2 s → 60 s** (doubling, capped).
- `team.json` = `{ "relayUrl": "wss://…", "secret": "<64 hex chars>" }`; gitignored; dev/test without it → LAN-only, quietly; `npm run dist` fails without it unless `DESKKNOCK_LAN_ONLY=1`.
- App version **0.2.0**; 0.1.x peers keep working on the LAN (`PROTOCOL_VERSION` unchanged).
- Hosting: Osman's personal Cloudflare account, free tier. Never commit secrets or account ids.
- Never `--no-sandbox`. Commit messages: no co-author lines.

## Review Focus

1. **Relay unreachable at start, or drops later** → app starts normally, LAN peers unaffected, reconnects with backoff, no hang or crash. (Task 4: `relay down at start then up → connects`, `relay drop → reconnect, LAN unaffected`.)
2. **Same teammate on both paths, one path drops** → one row, stays online, no flicker. (Task 5: `lan drop while relay up keeps peer online without offline event`.)
3. **Wrong team secret / tampered or garbage relay data** → dropped, never crashes, never shown. (Task 1: `open rejects tampered`; Task 4: `garbage envelope is ignored`.)
4. **Teammate's relay socket is replaced (reconnect from new network)** → others see no leave/offline. (Task 2: `re-register replaces without leave`.)
5. **0.1.x teammate on the LAN only** → still listed and knockable. (Task 5: `lan-only peer works with relay disabled and enabled`.)

---

### Task 1: Team config and crypto

**Files:**
- Create: `src/core/teamCrypto.ts`, `src/core/teamConfig.ts`, `scripts/make-team.mjs`, `tests/core/teamCrypto.test.ts`, `tests/core/teamConfig.test.ts`
- Modify: `.gitignore` (add `team.json`)

**Interfaces:**
- Produces:
```ts
// teamCrypto.ts (Node crypto only)
export interface TeamKeys { authToken: string /* hex */; roomId: string /* hex = sha256(authToken) */; payloadKey: Buffer /* 32 bytes */ }
export function deriveTeamKeys(secretHex: string): TeamKeys; // authToken = HMAC-SHA256(secret, "deskknock-auth"); payloadKey = HKDF-SHA256(secret, salt "deskknock", info "payload", 32)
export function seal(key: Buffer, plaintext: string): string; // base64(nonce12 || ciphertext || tag16), AES-256-GCM
export function open(key: Buffer, sealed: string): string | null; // null on any failure, never throws
// teamConfig.ts
export interface TeamConfig { relayUrl: string; secret: string }
export function parseTeamConfig(json: string): TeamConfig | null; // relayUrl must start with wss://, secret /^[0-9a-f]{64}$/
```
- `scripts/make-team.mjs <relayUrl>` writes `team.json` with a fresh 32-byte random secret; refuses to overwrite an existing file unless `--force`.

- [ ] **Step 1: Failing tests:** `deriveTeamKeys is deterministic`; `roomId equals sha256(authToken)`; `different secrets → different roomId and payloadKey`; `seal/open round-trips unicode`; `open rejects tampered` (flip one byte → `null`); `open rejects wrong key` → `null`; `open rejects garbage` (`"!!"`, `""`) → `null`; `seal uses fresh nonce` (same plaintext twice → different output); config: `valid parses`, `http url rejected`, `short secret rejected`, `non-json → null`.
- [ ] **Step 2:** `npx vitest run tests/core/teamCrypto.test.ts tests/core/teamConfig.test.ts` → FAIL.
- [ ] **Step 3:** Implement. **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit `feat: team config and relay crypto`.

### Task 2: Relay worker

**Files:**
- Create: `relay/package.json`, `relay/wrangler.toml`, `relay/tsconfig.json`, `relay/vitest.config.ts`, `relay/src/index.ts`, `relay/src/room.ts`, `relay/test/room.test.ts`
- Modify: root `package.json` scripts: `"relay:test": "npm --prefix relay test"`, `"relay:deploy": "npm --prefix relay run deploy"`; root `vitest.config.ts` excludes `relay/**`.

**Interfaces:**
- Produces the relay wire protocol (JSON text frames):
```ts
// client → relay
type ClientFrame = { t: 'reg'; peerId: string } | { t: 'send'; to: string | null /* null = all others */; data: string };
// relay → client
type RelayFrame =
  | { t: 'peers'; ids: string[] }        // reply to reg: others currently in the room
  | { t: 'join'; id: string } | { t: 'leave'; id: string }
  | { t: 'msg'; from: string; data: string };
```
- HTTP: `GET /health` → `200 ok` (text). `GET /ws?token=<authToken hex>` → WebSocket upgrade into the Durable Object named `sha256hex(token)`; missing/malformed token (not 64 hex) → `400`.
- Room rules: first frame must be `reg` (else close 1008); `peerId` 1–64 chars `[A-Za-z0-9-]`; `from` = registered peerId; frames > 256 KB, a 51st connection, or > 20 frames/s per connection → that frame dropped / connection closed 1008; re-`reg` of an existing peerId closes the old socket **without** emitting `leave`; socket close → `leave` to others; nothing persisted. Use WebSocket hibernation (`state.acceptWebSocket`, attachments for peerId).
- `wrangler.toml`: name `deskknock-relay`, Durable Object binding `ROOM`, migration `new_sqlite_classes` (free tier). No account id in the file (wrangler uses the logged-in account).

- [ ] **Step 1: Failing tests** (`@cloudflare/vitest-pool-workers`, via `SELF.fetch`): `health returns ok`; `ws without token → 400`; `reg then peers lists others`; `send to peer delivers msg with stamped from` (client sends forged `from`, receiver sees real one); `broadcast reaches all others not sender`; `first frame not reg → closed 1008`; `oversized frame (256 KB + 1) dropped/closed`; `re-register replaces without leave` (A, B in room; A reconnects as A → B gets no `leave`, gets no duplicate join issues, and messages reach the new A socket); `close emits leave`; `different tokens are isolated rooms`.
- [ ] **Step 2:** `npm run relay:test` → FAIL. **Step 3:** Implement. **Step 4:** → PASS.
- [ ] **Step 5:** Commit `feat: deskknock relay worker`.

### Task 3: Deploy and network gate (Osman, manual — STOP POINT)

**Files:** Create `docs/RELAY.md` (deploy, probe, rotate secret, free-tier notes).

- [ ] **Step 1:** Write `docs/RELAY.md`: `npx wrangler login` (once), `npm run relay:deploy` (prints `https://deskknock-relay.<sub>.workers.dev`), then `node scripts/make-team.mjs wss://deskknock-relay.<sub>.workers.dev/ws`; probe command for every office network: `curl -sS https://deskknock-relay.<sub>.workers.dev/health` → `ok`; secret rotation = new `team.json` + reinstall everyone; free-tier limits.
- [ ] **Step 2:** Commit `docs: relay deploy and probe guide`.
- [ ] **Step 3: STOP.** Hand to Osman: deploy, create `team.json`, run the probe on each office network and at home. Continue to Task 4 only when every office network prints `ok`. If any network fails, stop and decide with Osman (e.g. custom domain on his account).

### Task 4: RelayTransport

**Files:**
- Create: `src/main/relayTransport.ts`, `tests/helpers/fakeRelay.ts`, `tests/main/relayTransport.test.ts`

**Interfaces:**
- Consumes: `deriveTeamKeys`, `seal`, `open` (Task 1); relay protocol (Task 2); `Message`, `encode`, `decode` (`src/core/protocol.ts`); `TransportOpts['hello' | 'photo' | 'hasPhoto']` (`src/main/transport.ts`).
- Produces:
```ts
export type RelayStatus = 'connecting' | 'connected' | 'unreachable';
export interface RelayTransportOpts { relayUrl: string; secret: string; peerId: string; hello: TransportOpts['hello']; photo: TransportOpts['photo']; hasPhoto: TransportOpts['hasPhoto']; minBackoffMs?: number /* 2000 */; maxBackoffMs?: number /* 60000 */ }
export class RelayTransport extends EventEmitter { // same events as Transport: 'hello', 'online', 'message', 'photo'; plus 'status'(RelayStatus)
  constructor(o: RelayTransportOpts);
  start(): void; close(): Promise<void>;
  isConnected(peerId: string): boolean; // peer currently in the room AND hello received
  send(peerId: string, m: Message): boolean; // false if not deliverable now
  broadcast(m: Message): void;
  get status(): RelayStatus;
}
```
- Behaviour: connect `relayUrl?token=<authToken>`; send `reg`; on `peers`/`join` send our encrypted `hello` to that peer; a peer is online after its `hello` decrypts and decodes; `leave` → `online false`; each `data` = `seal(payloadKey, encode(m))`; undecryptable/undecodable data dropped silently (debug log); photo flow mirrors the LAN transport (`getPhoto` when `!hasPhoto(hash)`, verify sha256 before emitting `photo`); on socket loss all relay peers go offline, status `unreachable`, reconnect with doubling backoff from `minBackoffMs` to `maxBackoffMs`, reset on success.
- `tests/helpers/fakeRelay.ts`: an in-process `ws` server implementing Task 2's protocol (reg/peers/join/leave/msg, stamped `from`), with `stop()`/`start()` to simulate outages.

- [ ] **Step 1: Failing tests** (two RelayTransports, same secret, fake relay, small backoffs): `hello exchange → online on both`; `send delivers message`; `broadcast reaches peer`; `photo fetched once and hash-verified`; `wrong secret peer never comes online` (different secret, same room forced via fake relay) ; `garbage envelope is ignored` (fake relay injects `{t:'msg',from:'x',data:'junk'}` → no event, no throw); `leave → online false`; `relay down at start then up → connects` (status unreachable → connected); `relay drop → reconnect` (peers offline then online again; backoff respected).
- [ ] **Step 2:** → FAIL. **Step 3:** Implement. **Step 4:** → PASS.
- [ ] **Step 5:** Commit `feat: relay transport`.

### Task 5: Router (LAN first, relay fallback)

**Files:**
- Create: `src/main/router.ts`, `tests/main/router.test.ts`
- Modify: `src/main/transport.ts` — `send()` returns `boolean` (true if written to an open socket); existing callers/tests unaffected.

**Interfaces:**
- Consumes: `Transport` (LAN), `RelayTransport` (Task 4).
- Produces:
```ts
export interface PeerLink extends EventEmitter { isConnected(id: string): boolean; send(id: string, m: Message): boolean; broadcast(m: Message): void }
export class Router extends EventEmitter { // emits 'hello', 'online', 'message', 'photo' exactly like Transport
  constructor(lan: PeerLink, relay: PeerLink | null);
  isConnected(id: string): boolean; // lan || relay
  send(id: string, m: Message): boolean; // lan if connected; if lan.send returns false (or not connected) → relay.send once
  broadcast(m: Message): void; // per peer, via the path send() would pick; peers on neither path skipped
  setRelay(relay: PeerLink | null): void;
}
```
- `online` is emitted only on the union changing (false→true when the first path comes up, true→false only when both are down). `hello`/`photo`/`message` are forwarded from either path (duplicates harmless: registry upsert and engine id handling already idempotent).

- [ ] **Step 1: Failing tests** (fake PeerLinks as EventEmitters): `online once when both paths come up`; `lan drop while relay up keeps peer online without offline event`; `offline only when both down`; `send prefers lan`; `send falls back to relay when lan.send returns false`; `broadcast uses one path per peer`; `lan-only peer works with relay disabled and enabled`; `messages from either path are forwarded`.
- [ ] **Step 2:** → FAIL. **Step 3:** Implement (+ Transport.send boolean; keep its tests green). **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: router merges LAN and relay paths`.

### Task 6: Wiring, packaging, docs (v0.2.0)

**Files:**
- Modify: `src/main/app.ts`, `src/core/appState.ts`, `src/renderer/main/App.tsx`, `electron-builder.yml`, `package.json`, `docs/INSTALL.md`, `docs/MANUAL-CHECKS.md`
- Create: `scripts/check-team.mjs`, `tests/core/appState.test.ts` additions (or a new test file if none fits)

**Interfaces:**
- Consumes: `parseTeamConfig` (Task 1), `RelayTransport` (Task 4), `Router` (Task 5).
- Changes: app reads `team.json` from `process.resourcesPath` when packaged, repo root in dev; if valid → `RelayTransport` started and passed to `Router`, else LAN-only. All current `transport.*` uses for peer traffic go through the `Router` (Discovery keeps dialling the LAN `Transport`). Pushed state gains `relay: 'off' | RelayStatus`; main window header shows "Team relay: connected" / "Team relay unreachable — same-network teammates only" / nothing when `off`.
- Packaging: `extraResources` includes `team.json` (to `resources/team.json`); `"dist"` becomes `node scripts/check-team.mjs && npm run build && electron-builder --linux deb`; `check-team.mjs` exits 1 with a clear message if `team.json` is missing/invalid and `DESKKNOCK_LAN_ONLY` ≠ `1`. Version `0.2.0`.
- Docs: INSTALL.md — installer contains the team code, share only within the team, relay works from any network. MANUAL-CHECKS — "## Relay": two laptops on different office networks see and knock each other; unplug/disable internet on one → same-network teammates still work and the window says relay unreachable; reconnect → relay connected again; a 0.1.x teammate on the same network still appears.

- [ ] **Step 1: Failing tests:** appState/statusline helper renders the three relay labels exactly as above; `check-team` exits 1 without team.json and 0 with a valid one or `DESKKNOCK_LAN_ONLY=1` (spawn it in a temp dir).
- [ ] **Step 2:** → FAIL. **Step 3:** Implement wiring + packaging + docs. **Step 4:** `npm test`, `npm run build`, `npm run relay:test` → PASS; `DESKKNOCK_LAN_ONLY=1 npm run dist` builds; inspect the deb: `resources/team.json` present only when the file existed.
- [ ] **Step 5:** Commit `feat: relay wiring, packaging and docs (v0.2.0)`.
