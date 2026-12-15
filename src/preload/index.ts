import { contextBridge, ipcRenderer } from 'electron'

// Overlay API (only used by the overlay window).
contextBridge.exposeInMainWorld('overlay', {
  onShow: (cb: (payload: unknown) => void) => {
    ipcRenderer.on('overlay:show', (_e, payload) => cb(payload))
  },
  // Tell main the listener is registered; main then flushes any pending payload.
  ready: () => {
    ipcRenderer.send('overlay:ready')
  },
  answer: (id: string, a: import('../core/messages').Reply) => {
    ipcRenderer.send('overlay:answer', id, a)
  },
  // ✏️ Reply… clicked: main opens a separate prompt window for this knock id.
  replyPrompt: (id: string) => {
    ipcRenderer.send('overlay:replyPrompt', id)
  },
  // Reply peek's ✏️ Reply… clicked: main opens a custom-message prompt to whoever answered.
  messageBack: (id: string) => {
    ipcRenderer.send('overlay:messageBack', id)
  }
})

// Main window API.
contextBridge.exposeInMainWorld('deskknock', {
  onState: (cb: (s: unknown) => void) => {
    ipcRenderer.on('deskknock:state', (_e, s) => cb(s))
    ipcRenderer.send('deskknock:ready') // main replies with the current state
  },
  knock: (peerId: string, message?: unknown) =>
    message === undefined ? ipcRenderer.send('deskknock:knock', peerId) : ipcRenderer.send('deskknock:knock', peerId, message),
  // ✏️ Custom…: main opens a prompt window to type a message for this teammate.
  custom: (peerId: string) => ipcRenderer.send('deskknock:custom', peerId),
  cancel: (peerId: string) => ipcRenderer.send('deskknock:cancel', peerId),
  saveSettings: (s: unknown) => ipcRenderer.send('deskknock:saveSettings', s),
  chooseCharacter: () => ipcRenderer.send('deskknock:chooseCharacter'),
  setMyStatus: (s: unknown) => ipcRenderer.send('deskknock:setMyStatus', s),
  setPaused: (paused: boolean) => ipcRenderer.send('deskknock:setPaused', paused),
  setAutostart: (enabled: boolean) => ipcRenderer.send('deskknock:setAutostart', enabled)
})

// Prompt window API (the message box). Not named `prompt`: window.prompt is a DOM built-in.
contextBridge.exposeInMainWorld('dkPrompt', {
  load: () => ipcRenderer.invoke('prompt:load'),
  // Resolves to an error to show (window stays open), or null. Pose: the custom-mode pose chip.
  submit: (text: string, pose?: string) => ipcRenderer.invoke('prompt:submit', text, pose),
  // A quick-reply / saved-message chip (index into the context's chips). Same result as submit.
  chip: (index: number) => ipcRenderer.invoke('prompt:chip', index),
  cancel: () => ipcRenderer.send('prompt:cancel')
})

// Character picker window API.
contextBridge.exposeInMainWorld('picker', {
  load: (): Promise<{ cast: import('../core/cast').CastEntry[]; characterId: string }> => ipcRenderer.invoke('picker:load'),
  save: (id: string): Promise<void> => ipcRenderer.invoke('picker:save', id)
})
