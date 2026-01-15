// 预加载脚本：安全桥接 API
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('petAPI', {
  getState: () => ipcRenderer.invoke('get-state'),
  performAction: action => ipcRenderer.invoke('perform-action', action),
  moveWindow: (dx, dy) => ipcRenderer.invoke('move-window', dx, dy),
  getDisplayBounds: () => ipcRenderer.invoke('get-display-bounds'),
  togglePassThrough: () => ipcRenderer.invoke('toggle-pass-through'),
  // 聊天相关
  chat: userMessage => ipcRenderer.invoke('chat', userMessage),
  updateChatConfig: config => ipcRenderer.invoke('update-chat-config', config),
  getChatConfig: () => ipcRenderer.invoke('get-chat-config'),
  // 局域网聊天相关
  lanChatStart: () => ipcRenderer.invoke('lan-chat-start'),
  lanChatStop: () => ipcRenderer.invoke('lan-chat-stop'),
  lanChatStatus: () => ipcRenderer.invoke('lan-chat-status'),
  lanChatPeers: () => ipcRenderer.invoke('lan-chat-peers'),
  lanChatConnectRandom: () => ipcRenderer.invoke('lan-chat-connect-random'),
  lanChatSendMessage: (receiverId, content) =>
    ipcRenderer.invoke('lan-chat-send-message', receiverId, content),
  lanChatSessions: () => ipcRenderer.invoke('lan-chat-sessions'),
  lanChatSessionMessages: sessionId => ipcRenderer.invoke('lan-chat-session-messages', sessionId),
  lanChatCreateSession: (peerId, peerName) =>
    ipcRenderer.invoke('lan-chat-create-session', peerId, peerName),
  lanChatCloseSession: sessionId => ipcRenderer.invoke('lan-chat-close-session', sessionId),
  lanChatSetActiveSession: sessionId =>
    ipcRenderer.invoke('lan-chat-set-active-session', sessionId),
  lanChatConfig: () => ipcRenderer.invoke('lan-chat-config'),
  lanChatUpdateConfig: updates => ipcRenderer.invoke('lan-chat-update-config', updates),
  // 应用控制
  quit: () => ipcRenderer.send('quit-app'),
  // 事件监听
  onState: cb => {
    ipcRenderer.removeAllListeners('pet-state')
    ipcRenderer.on('pet-state', (_, state) => cb(state))
  },
  onShowSettings: cb => {
    ipcRenderer.removeAllListeners('show-settings')
    ipcRenderer.on('show-settings', () => cb())
  },
  // 局域网聊天事件监听
  onLanChatPeerDiscovered: cb => {
    ipcRenderer.on('lan-chat-peer-discovered', (_, data) => cb(data))
  },
  onLanChatPeerLost: cb => {
    ipcRenderer.on('lan-chat-peer-lost', (_, data) => cb(data))
  },
  onLanChatMessageSent: cb => {
    ipcRenderer.on('lan-chat-message-sent', (_, message) => cb(message))
  },
  onLanChatMessageReceived: cb => {
    ipcRenderer.on('lan-chat-message-received', (_, message) => cb(message))
  },
  onLanChatSessionCreated: cb => {
    ipcRenderer.on('lan-chat-session-created', (_, session) => cb(session))
  },
  onLanChatSessionClosed: cb => {
    ipcRenderer.on('lan-chat-session-closed', (_, data) => cb(data))
  },
  onShowLanChat: cb => {
    ipcRenderer.on('show-lan-chat', (_, data) => cb(data))
  },
})
