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
  // Only after the user clicks ✏️ Reply…: main makes the overlay focusable and focuses it.
  wantFocus: () => {
    ipcRenderer.send('overlay:wantFocus')
  },
  // Typed reply sent or cancelled: main makes the overlay non-focusable again and blurs it.
  releaseFocus: () => {
    ipcRenderer.send('overlay:releaseFocus')
  }
})

// Main window API.
contextBridge.exposeInMainWorld('deskknock', {
  onState: (cb: (s: unknown) => void) => {
    ipcRenderer.on('deskknock:state', (_e, s) => cb(s))
    ipcRenderer.send('deskknock:ready') // main replies with the current state
  },
  knock: (peerId: string) => ipcRenderer.send('deskknock:knock', peerId),
  cancel: (peerId: string) => ipcRenderer.send('deskknock:cancel', peerId),
  saveSettings: (s: unknown) => ipcRenderer.send('deskknock:saveSettings', s),
  editCharacter: () => ipcRenderer.send('deskknock:editCharacter')
})

// Character builder window API.
contextBridge.exposeInMainWorld('builder', {
  load: () => ipcRenderer.invoke('builder:load'),
  save: (c: unknown, photo?: Uint8Array | null) => ipcRenderer.invoke('builder:save', c, photo)
})
