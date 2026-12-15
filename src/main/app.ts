import { app, BrowserWindow, ipcMain, nativeImage, powerMonitor, type NativeImage } from 'electron';
import { readFileSync } from 'node:fs';
import { homedir, userInfo } from 'node:os';
import { join } from 'node:path';
import { Store, type Settings } from '../core/store';
import { acceptsTrafficFrom } from '../core/acceptsTraffic';
import { PeerRegistry, supportsLongText, type PeerView } from '../core/peers';
import { AVAILABLE, parseStatus, statusExpired, type MyStatus } from '../core/status';
import { PROTOCOL_VERSION, type Message } from '../core/protocol';
import { KnockEngine, type OutgoingView } from '../core/knockEngine';
import { ensureCharacterId, isCharacterId, replyPose, resolveCharacterId, type CastEntry } from '../core/cast';
import { ANSWER_SHOWN_MS } from '../core/statusText';
import { TRAY_EMPTY_LABEL, trayHeader, trayTeammateItems, type TrayChoice } from '../core/trayItems';
import { isValidMessage, MAX_MESSAGE_LEN, LEGACY_MESSAGE_LEN, type KnockMessage } from '../core/messages';
import { customMessage, engineRefusal, fitsPeer, knockRefusal, refusalText, type KnockRefusal } from '../core/knockGuard';
import { displayName } from '../core/displayName';
import type { AppState, RelayStatus } from '../core/appState';
import { parseTeamConfig, type TeamConfig } from '../core/teamConfig';
import { listenErrorMessage } from '../core/network';
import { sanitizeSettings } from '../core/settingsInput';
import { Transport } from './transport';
import { RelayTransport } from './relayTransport';
import { Router } from './router';
import { Discovery } from './discovery';
import { OverlayManager } from './overlay';
import { watchScreenLock } from './lockWatcher';
import { createTray, type TrayHandle } from './tray';
import { autostartState, ensureAutostart, HIDDEN_FLAG, setAutostart } from './autostart';
import { focusCurrentPrompt, openPrompt } from './prompt';
import { MAX_PROMPT_CHIPS, promptPeer } from '../core/prompt';
import { charactersDir, loadCast } from './castAssets';

const CONFIG_DIR = join(homedir(), '.config', 'DeskKnock');

/** team.json ships in the installer's resources; dev runs read the repo root. Null → LAN only. */
function loadTeamConfig(): TeamConfig | null {
  const file = app.isPackaged ? join(process.resourcesPath, 'team.json') : join(app.getAppPath(), 'team.json');
  let raw: string;
  try {
    raw = readFileSync(file, 'utf8');
  } catch (e) {
    // Never log the contents (or the path-quoting message): it holds the team secret.
    const code = (e as NodeJS.ErrnoException).code ?? 'unknown';
    if (code === 'ENOENT') console.log('DeskKnock: no team.json; same-network teammates only');
    else console.warn(`DeskKnock: cannot read team.json (${code}); same-network teammates only`);
    return null;
  }
  const cfg = parseTeamConfig(raw);
  if (!cfg) console.warn('DeskKnock: team.json is invalid; same-network teammates only');
  return cfg;
}

function defaultName(): string {
  try { return userInfo().username; } catch { return 'Teammate'; }
}

/** Starts everything; returns a function that brings the main window to the front. */
export function startApp(): () => void {
  const store = new Store(CONFIG_DIR);
  let settings = store.loadSettings();
  if (!settings.name) {
    settings = { ...settings, name: defaultName() };
    store.saveSettings(settings);
  }
  const castDir = charactersDir(app.isPackaged, process.resourcesPath, app.getAppPath());
  let cast: CastEntry[] = loadCast(castDir);
  if (cast.length === 0) {
    console.error(`DeskKnock: no characters in ${castDir} (packaging bug); using a placeholder`);
    cast = [{ id: 'c01', label: 'c01' }];
  }
  // Only a fresh install starts hidden in the tray; upgrades (e.g. from 0.3.x) and cast re-rolls show the window.
  const firstRun = store.freshInstall;
  // No (valid) character yet — fresh install, the first 0.4.0 start after 0.3.x, or a cast member that was
  // removed: assign a random cast member; they can change it from Settings. Files left by 0.3.x are never deleted.
  const assigned = ensureCharacterId(settings.characterId, cast);
  if (assigned.changed) {
    settings = { ...settings, characterId: assigned.id };
    store.saveSettings(settings);
  }
  const appVersion = app.getVersion();
  /** A peer's character as this build can show it (unknown or missing ids → the first cast entry). */
  const castId = (id: unknown): string => resolveCharacterId(id, cast);

  let mainWindow: BrowserWindow | null = null;
  let pickerWindow: BrowserWindow | null = null;
  let tray: TrayHandle | null = null;
  let quitting = false;
  let locked = false;
  let networkError: string | null = null;

  const hello = (): Extract<Message, { t: 'hello' }> => ({
    t: 'hello', peerId: settings.peerId, name: settings.name, appVersion,
    protocolVersion: PROTOCOL_VERSION, characterId: settings.characterId,
  });
  const presence = (): Message => ({ t: 'presence', paused: settings.paused, away: locked, status: settings.myStatus });

  // ---------- core objects ----------
  const transport = new Transport({ port: settings.port, hello });
  const team = loadTeamConfig();
  const relay = team ? new RelayTransport({
    relayUrl: team.relayUrl,
    secret: team.secret,
    peerId: settings.peerId,
    hello,
  }) : null;
  let relayStatus: 'off' | RelayStatus = relay ? relay.status : 'off';
  // All peer traffic goes through the router (LAN first, relay fallback); Discovery dials the LAN transport.
  const router = new Router(transport, relay);
  const registry = new PeerRegistry(store.loadCachedPeers().filter((p) => p.peerId !== settings.peerId));
  registry.on('lastSeen', (peerId: string, t: number) => store.setLastSeen(peerId, t));
  const overlay = new OverlayManager();
  const outgoing = new Map<string, OutgoingView>();

  const peerView = (peerId: string): PeerView =>
    registry.list().find((p) => p.peerId === peerId) ?? {
      peerId, name: 'Someone', appVersion: '', protocolVersion: PROTOCOL_VERSION, characterId: cast[0].id,
      online: true, compatible: true, paused: false, away: false, status: AVAILABLE, lastSeen: null,
    };

  // ---------- tray menu (coalesced to at most ~2 rebuilds/s) ----------
  const TRAY_MIN_INTERVAL_MS = 500;
  let trayTimer: NodeJS.Timeout | null = null;
  let lastTrayBuild = 0;
  // Tray row icons: the character's face (32 px, plus 64 px for HiDPI), loaded once per cast id.
  const faceIcons = new Map<string, NativeImage | null>();
  const faceIcon = (id: string): NativeImage | null => {
    let img = faceIcons.get(id);
    if (img === undefined) {
      const x1 = nativeImage.createFromPath(join(castDir, id, 'face32.png'));
      const x2 = nativeImage.createFromPath(join(castDir, id, 'face64.png'));
      if (!x1.isEmpty() && !x2.isEmpty()) x1.addRepresentation({ scaleFactor: 2, buffer: x2.toPNG() });
      img = x1.isEmpty() ? null : x1;
      faceIcons.set(id, img);
    }
    return img;
  };
  const rebuildTray = (): void => {
    trayTimer = null;
    if (!tray || quitting) return;
    lastTrayBuild = Date.now();
    const peers = registry.list();
    const items = trayTeammateItems(peers, Object.fromEntries(outgoing), lastTrayBuild, settings.peerId, settings.messages);
    tray.update({
      header: trayHeader(peers, settings.peerId),
      emptyLabel: TRAY_EMPTY_LABEL,
      teammates: items.map((i) => {
        const id = castId(i.characterId);
        const icon = faceIcon(id);
        return {
          label: i.label,
          enabled: i.enabled,
          icon,
          iconKey: icon ? id : '',
          choices: i.choices,
          onChoose: (c: TrayChoice) => {
            if (c.kind === 'plain') knockWith(i.peerId);
            else if (c.kind === 'message') knockWith(i.peerId, c.message);
            else if (c.kind === 'custom') openCustom(i.peerId);
            else cancelKnock(i.peerId);
          },
        };
      }),
    });
  };
  const scheduleTray = (): void => {
    if (trayTimer || quitting) return;
    trayTimer = setTimeout(rebuildTray, Math.max(0, lastTrayBuild + TRAY_MIN_INTERVAL_MS - Date.now()));
  };

  // ---------- state push (coalesced) ----------
  let pushQueued = false;
  const pushState = (): void => {
    scheduleTray();
    if (pushQueued) return;
    pushQueued = true;
    setImmediate(() => {
      pushQueued = false;
      if (!mainWindow || mainWindow.isDestroyed()) return;
      const s: AppState = {
        peers: registry.list().filter((p) => p.peerId !== settings.peerId).map((p) => ({ ...p, characterId: castId(p.characterId) })),
        outgoing: Object.fromEntries(outgoing),
        updateAvailable: registry.newerAppVersionSeen(appVersion),
        networkError,
        settings,
        relay: relayStatus,
        cast,
        autostart: autostartState(homedir()),
      };
      mainWindow.webContents.send('deskknock:state', s);
    });
  };

  const engine = new KnockEngine({
    send: (peerId, m) => router.send(peerId, m),
    showIncoming: (k, waitingBehind) => {
      const caller = peerView(k.fromPeerId);
      overlay.showKnock({
        id: k.id, caller, characterId: castId(caller.characterId), pose: k.message?.pose ?? 'idle',
        reminder: k.reminder, waitingBehind, muted: settings.muted, message: k.message,
      });
    },
    hideIncoming: (id) => overlay.hide(id),
    showReply: (fromPeerId, r) => {
      const from = peerView(fromPeerId);
      overlay.showReply({ from, characterId: castId(from.characterId), pose: replyPose(r.answer), reply: r });
    },
    outgoingChanged: (peerId, view) => {
      outgoing.set(peerId, view);
      pushState();
      // An answer shows in the tray for ANSWER_SHOWN_MS; rebuild then so the teammate's status comes back.
      if (view.kind === 'coming' || view.kind === 'busy' || view.kind === 'text') {
        setTimeout(scheduleTray, Math.max(0, view.at + ANSWER_SHOWN_MS + 1000 - Date.now())).unref?.();
      }
    },
  });
  engine.setPaused(settings.paused);
  overlay.onAnswer((id, a) => engine.answer(id, a));
  overlay.onMessageBack((peerId) => openCustom(peerId));
  // The reply prompt's header: the caller as the registry sees them now (status may have changed since the knock).
  overlay.onPeerInfo((from, characterId) => promptPeer(peerView(from.peerId), characterId, Date.now()));

  // ---------- router → registry / engine ----------
  router.on('hello', (_peerId: string, h: Extract<Message, { t: 'hello' }>) => {
    registry.upsertFromHello(h);
    const { t: _t, ...profile } = h;
    store.cachePeer(profile);
  });
  router.on('online', (peerId: string, online: boolean) => {
    registry.setOnline(peerId, online);
    engine.peerOnline(peerId, online);
    if (online) router.send(peerId, presence());
  });
  router.on('message', (peerId: string, m: Message) => {
    if (m.t === 'presence') {
      const p = { paused: m.paused, away: m.away };
      registry.setPresence(peerId, { ...p, status: m.status });
      engine.peerPresence(peerId, p);
    } else {
      // Knock/reply/cancel/status only from known, compatible peers.
      if (!acceptsTrafficFrom(registry.list().find((p) => p.peerId === peerId))) return;
      engine.onMessage(peerId, m);
    }
  });
  registry.on('changed', pushState);
  relay?.on('status', (s: RelayStatus) => { relayStatus = s; pushState(); });

  const discovery = new Discovery({
    peerId: settings.peerId, name: settings.name, port: settings.port,
    connect: (host, port) => transport.connect(host, port),
    isConnected: (peerId) => transport.isConnected(peerId),
  });

  transport.listen().then(
    () => {
      discovery.start();
      discovery.setManualPeers(settings.manualPeers);
    },
    (err) => {
      // Without our own port we can't be reached; don't advertise or dial under our peerId.
      console.error(`DeskKnock: cannot listen on port ${settings.port}:`, err?.message ?? err);
      networkError = listenErrorMessage(settings.port, err);
      void transport.close();
      pushState();
    },
  );

  // The relay doesn't need our LAN port, so it starts even if listening failed.
  relay?.start();

  const tickTimer = setInterval(() => engine.tick(), 1000);

  // ---------- lock / pause ----------
  let stopLockWatch: () => void = () => {};
  void watchScreenLock((l) => {
    locked = l;
    engine.setLocked(l);
    router.broadcast(presence());
  }).then((stop) => {
    if (quitting) stop(); else stopLockWatch = stop;
  });

  const setPaused = (paused: boolean): void => {
    if (settings.paused === paused) return;
    settings = { ...settings, paused };
    store.saveSettings(settings);
    engine.setPaused(paused);
    router.broadcast(presence());
    pushState();
  };

  const setMyStatus = (status: MyStatus): void => {
    settings = { ...settings, myStatus: status };
    store.saveSettings(settings);
    router.broadcast(presence());
    pushState();
  };
  // A timed status ends on its own: back to Available, and tell everyone (receivers also check their own clock).
  // Checked once at start too, so a status that ran out while the app was closed doesn't linger.
  const expireMyStatus = (): void => {
    if (statusExpired(settings.myStatus, Date.now())) setMyStatus(AVAILABLE);
  };
  expireMyStatus();
  const statusTimer = setInterval(() => {
    expireMyStatus();
    scheduleTray(); // teammates' timed statuses run out on our clock too
  }, 30_000);

  // ---------- knock / cancel (shared by the main window, the tray menu and the custom prompt) ----------
  type KnockResult = { ok: true } | { ok: false; reason: KnockRefusal };
  const knockWith = (peerId: unknown, message?: KnockMessage): KnockResult => {
    const p = typeof peerId === 'string' ? registry.list().find((x) => x.peerId === peerId) : undefined;
    // The engine doesn't know self or compatibility; check those (and the registry's view) first.
    const refused = knockRefusal(peerId, settings.peerId, p);
    if (refused) return { ok: false, reason: refused };
    // Never send what a 0.4.x teammate would silently drop.
    if (message && !fitsPeer(message.text, p!, 'message')) return { ok: false, reason: 'tooLong' };
    if (engine.knock(peerId as string, message)) return { ok: true };
    // Engine refusal: a knock is still unanswered (busy), or the peer answered moments ago (cooldown).
    return { ok: false, reason: engineRefusal(outgoing.get(peerId as string)) };
  };
  // ✏️ Custom…: type a message in a prompt window; refusals show inline and keep it open.
  const openCustom = (peerId: unknown): void => {
    if (typeof peerId !== 'string' || peerId === settings.peerId) return;
    // A prompt is already open (a reply, or a custom message): bring it back rather than lose its text.
    if (focusCurrentPrompt()) return;
    const peer = peerView(peerId);
    const name = displayName(peer.name);
    const shortOnly = !supportsLongText(peer.appVersion);
    // The saved messages as shown when the box opened: a chip index always means the chip the person saw.
    const saved = settings.messages.slice(0, MAX_PROMPT_CHIPS);
    const send = (m: KnockMessage): string | null => {
      const r = knockWith(peerId, m);
      return r.ok ? null : refusalText(r.reason, name);
    };
    void openPrompt({
      title: `Knock ${name}`, placeholder: 'Type a message', maxLength: shortOnly ? LEGACY_MESSAGE_LEN : MAX_MESSAGE_LEN,
      ...(shortOnly ? { legacy: true, note: refusalText('tooLong', name) } : {}),
      context: {
        mode: 'custom', peer: promptPeer(peer, castId(peer.characterId), Date.now()),
        saved: saved.map((m) => ({ text: m.text, pose: m.pose })),
      },
      onSubmit: async (text, pose) => {
        const m = customMessage(text, pose);
        if (!m) return 'Type a message'; // the prompt only submits non-empty text; keep it open anyway
        return send(m);
      },
      // A saved message goes exactly as stored: its text, replies and pose.
      onChip: async (i) => {
        const m = saved[i];
        return m ? send({ text: m.text, replies: [...m.replies], pose: m.pose }) : null;
      },
    });
  };
  const cancelKnock = (peerId: unknown): void => {
    if (typeof peerId === 'string') engine.cancel(peerId);
  };

  // ---------- IPC from the main window ----------
  const fromMain = (e: Electron.IpcMainEvent): boolean => !!mainWindow && e.sender === mainWindow.webContents;

  ipcMain.on('deskknock:ready', (e) => { if (fromMain(e)) pushState(); });
  ipcMain.on('deskknock:knock', (e, peerId: unknown, message?: unknown) => {
    if (!fromMain(e)) return;
    if (message === undefined) { knockWith(peerId); return; }
    // Untrusted: only a well-formed message, copied (never a plain knock in its place).
    if (isValidMessage(message)) knockWith(peerId, { text: message.text, replies: [...message.replies], pose: message.pose });
  });
  ipcMain.on('deskknock:custom', (e, peerId: unknown) => { if (fromMain(e)) openCustom(peerId); });
  ipcMain.on('deskknock:cancel', (e, peerId: unknown) => { if (fromMain(e)) cancelKnock(peerId); });
  ipcMain.on('deskknock:saveSettings', (e, raw: unknown) => {
    if (!fromMain(e)) return;
    const next = sanitizeSettings(raw, settings, cast.map((c) => c.id));
    if (!next) { console.warn('ignoring invalid settings'); return; }
    const prev = settings;
    settings = next;
    store.saveSettings(settings);
    if (next.name !== prev.name || next.characterId !== prev.characterId) router.broadcast(hello());
    if (next.myStatus.kind !== prev.myStatus.kind || next.myStatus.until !== prev.myStatus.until) router.broadcast(presence());
    if (!networkError && next.manualPeers.join('\n') !== prev.manualPeers.join('\n')) discovery.setManualPeers(next.manualPeers);
    // muted is read on each knock; port applies after restart.
    pushState();
  });

  ipcMain.on('deskknock:setMyStatus', (e, raw: unknown) => { if (fromMain(e)) setMyStatus(parseStatus(raw)); });
  ipcMain.on('deskknock:setPaused', (e, paused: unknown) => { if (fromMain(e) && typeof paused === 'boolean') setPaused(paused); });
  ipcMain.on('deskknock:setAutostart', (e, enabled: unknown) => {
    if (!fromMain(e) || typeof enabled !== 'boolean' || !autostartState(homedir()).available) return;
    setAutostart(homedir(), enabled);
    pushState();
  });

  // ---------- IPC from the picker window ----------
  const fromPicker = (e: Electron.IpcMainInvokeEvent): boolean =>
    !!pickerWindow && !pickerWindow.isDestroyed() && e.sender === pickerWindow.webContents;

  ipcMain.handle('picker:load', (e) => {
    if (!fromPicker(e)) throw new Error('forbidden');
    return { cast, characterId: settings.characterId };
  });
  ipcMain.handle('picker:save', (e, id: unknown) => {
    if (!fromPicker(e)) throw new Error('forbidden');
    if (!isCharacterId(id) || !cast.some((c) => c.id === id)) throw new Error('invalid character');
    settings = { ...settings, characterId: id };
    store.saveSettings(settings);
    router.broadcast(hello());
    pushState();
    const win = pickerWindow;
    setImmediate(() => { if (win && !win.isDestroyed()) win.close(); });
  });
  ipcMain.on('deskknock:chooseCharacter', (e) => { if (fromMain(e)) openPicker(); });

  // ---------- windows ----------
  const openPicker = (): void => {
    if (pickerWindow && !pickerWindow.isDestroyed()) {
      if (pickerWindow.isMinimized()) pickerWindow.restore();
      pickerWindow.show();
      pickerWindow.focus();
      return;
    }
    const win = new BrowserWindow({
      width: 760,
      height: 560,
      title: 'Choose my character',
      autoHideMenuBar: true,
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    pickerWindow = win;
    win.on('closed', () => { if (pickerWindow === win) pickerWindow = null; });
    if (process.env['ELECTRON_RENDERER_URL']) win.loadURL(`${process.env['ELECTRON_RENDERER_URL']}/picker/index.html`);
    else win.loadFile(join(__dirname, '../renderer/picker/index.html'));
  };

  const createMainWindow = (): void => {
    const win = new BrowserWindow({
      width: 1000,
      height: 700,
      minWidth: 680,
      minHeight: 480,
      title: 'DeskKnock',
      autoHideMenuBar: true, // the File/Edit/View bar adds nothing here; Alt still shows it
      // Login autostart passes --hidden, and first run starts in the background: stay in the tray.
      // The window still exists so state pushes work.
      show: !firstRun && !process.argv.includes(HIDDEN_FLAG),
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    mainWindow = win;
    win.on('close', (e) => {
      if (quitting) return;
      e.preventDefault();
      win.hide();
    });
    if (process.env['ELECTRON_RENDERER_URL']) win.loadURL(`${process.env['ELECTRON_RENDERER_URL']}/main/index.html`);
    else win.loadFile(join(__dirname, '../renderer/main/index.html'));
  };

  const showMainWindow = (): void => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  };

  createMainWindow();
  tray = createTray({
    isPaused: () => settings.paused,
    onOpen: showMainWindow,
    onTogglePause: (paused) => setPaused(paused),
    onQuit: () => app.quit(),
    initial: { header: 'TEAM', emptyLabel: TRAY_EMPTY_LABEL, teammates: [] },
  });
  scheduleTray();
  // Login autostart comes from /etc/xdg/autostart (the .deb); this only upgrades an old per-user entry.
  if (app.isPackaged) ensureAutostart(homedir(), process.execPath);

  // Online teammates were last seen now: record it before we stop watching, or Last seen stays stale.
  const stampLastSeen = (): void => registry.stampOnlineLastSeen(Date.now(), settings.peerId);
  powerMonitor.on('suspend', stampLastSeen);

  app.on('before-quit', () => {
    if (!quitting) stampLastSeen();
    quitting = true;
    clearInterval(tickTimer);
    clearInterval(statusTimer);
    if (trayTimer) clearTimeout(trayTimer);
    stopLockWatch();
    discovery.stop();
    void transport.close();
    void relay?.close();
    tray?.destroy();
    tray = null;
  });

  return showMainWindow;
}
