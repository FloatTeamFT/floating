// 主进程入口
const {
  app,
  BrowserWindow,
  ipcMain,
  Tray,
  Menu,
  nativeImage,
  screen,
  globalShortcut,
} = require('electron')
const path = require('path')

// 业务 & 存储模块
const {
  feed,
  play,
  sleepAction,
  applyTick,
  normalizeState,
  DEFAULT_STATE,
} = require('./core/state-rules')
const { sendMessage } = require('./services/chat-service')
const {
  loadApiConfig,
  updateApiConfig: saveApiConfig,
  getConfigPath,
} = require('./services/api-config')

// 局域网聊天模块
const { Blockchain } = require('./core/blockchain')
const { P2PNetworkService } = require('./core/p2p-network')
const { ChatManager } = require('./core/chat-manager')
const { ChainStorage } = require('./core/chain-storage')
const { ChainConfig } = require('./core/chain-config')
const { UUIDHelper } = require('./core/uuid-helper')

// electron-store 原始实例用于窗口位置等附加字段保存
let store

// 默认状态（来自核心模块）
const defaultState = { ...DEFAULT_STATE, lastAction: '初始', activity: '等待指令' }

let petState = { ...defaultState } // 初始化后再合并持久化数据

// 聊天配置（从 data/petAPI.json 读取）
let chatConfig = {
  apiKey: '',
  baseURL: 'https://api.openai.com/v1',
  model: 'gpt-3.5-turbo',
}

// 局域网聊天模块实例
let chainConfig
let chainStorage
let blockchain
let p2pNetwork
let chatManager
let isLanChatEnabled = false

async function initStore() {
  const mod = await import('electron-store')
  const ElectronStore = mod.default
  const fs = require('fs')
  // 使用 userData 目录，开发和打包后都能正确工作
  const dataDir = path.join(app.getPath('userData'), 'data')
  try {
    if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true })
  } catch (e) {
    console.error('创建数据目录失败:', e)
  }
  store = new ElectronStore({ name: 'pet-state', cwd: dataDir })
  // 使用新存储层读取并归一化
  const persisted = store.get('petState') || {}
  petState = normalizeState({ ...persisted })

  // 从 data/petAPI.json 读取聊天配置
  chatConfig = loadApiConfig()
  console.log('[main] API 配置已加载:', getConfigPath())
  console.log('[main] 数据目录:', dataDir)
}

/**
 * 初始化局域网聊天系统
 */
async function initLanChat() {
  try {
    console.log('[LanChat] 初始化局域网聊天系统...')

    // 初始化配置
    chainConfig = new ChainConfig()
    await chainConfig.load()

    // 初始化存储
    chainStorage = new ChainStorage()
    await chainStorage.init()

    // 生成节点ID
    const nodeId = UUIDHelper.nodeId()
    console.log('[LanChat] 节点ID:', nodeId)

    // 初始化区块链
    const blockchainConfig = chainConfig.getBlockchainConfig()
    blockchain = new Blockchain({
      nodeId,
      difficulty: blockchainConfig.difficulty,
      miningInterval: blockchainConfig.miningInterval,
    })

    // 尝试加载已保存的区块链
    const savedChain = await chainStorage.loadBlockchain()
    if (savedChain && savedChain.chain.length > 0) {
      blockchain.chain = savedChain.chain
      blockchain.nodeId = savedChain.nodeId || nodeId
      console.log(`[LanChat] 已加载 ${savedChain.chain.length} 个区块`)
    } else {
      blockchain.createGenesisBlock()
      await chainStorage.saveBlockchain(blockchain)
      console.log('[LanChat] 已创建创世区块')
    }

    // 初始化P2P网络
    const networkConfig = chainConfig.getNetworkConfig()
    p2pNetwork = new P2PNetworkService({
      nodeId,
      port: networkConfig.port,
      broadcastPort: networkConfig.broadcastPort,
      discoveryInterval: networkConfig.discoveryInterval,
    })

    // 设置网络事件监听
    p2pNetwork.onPeerDiscovered = (peerId, peerInfo) => {
      console.log(`[LanChat] 发现节点: ${peerInfo.name} (${peerId})`)
      if (mainWindow) {
        mainWindow.webContents.send('lan-chat-peer-discovered', { peerId, peerInfo })
      }
    }

    p2pNetwork.onPeerLost = peerId => {
      console.log(`[LanChat] 节点离线: ${peerId}`)
      if (mainWindow) {
        mainWindow.webContents.send('lan-chat-peer-lost', { peerId })
      }
    }

    p2pNetwork.onMessageReceived = message => {
      console.log('[LanChat] 收到消息:', message)
      if (chatManager) {
        chatManager.receiveMessage(message)
      }
    }

    p2pNetwork.onBlockReceived = block => {
      console.log('[LanChat] 收到区块:', block.uuid)
      blockchain.syncBlocks(block)
      chainStorage.saveBlock(block)
    }

    // 初始化聊天管理器
    chatManager = new ChatManager({
      nodeId,
      nodeName: p2pNetwork.getNodeName(),
      blockchain,
      network: p2pNetwork,
      storage: chainStorage,
    })

    // 设置聊天事件监听
    chatManager.onMessageSent = message => {
      console.log('[LanChat] 消息已发送:', message.id)
      if (mainWindow) {
        mainWindow.webContents.send('lan-chat-message-sent', message)
      }
    }

    chatManager.onMessageReceived = message => {
      console.log('[LanChat] 收到聊天消息:', message.id)
      if (mainWindow) {
        mainWindow.webContents.send('lan-chat-message-received', message)
      }
    }

    chatManager.onSessionCreated = session => {
      console.log('[LanChat] 会话已创建:', session.id)
      if (mainWindow) {
        mainWindow.webContents.send('lan-chat-session-created', session)
      }
    }

    chatManager.onSessionClosed = sessionId => {
      console.log('[LanChat] 会话已关闭:', sessionId)
      if (mainWindow) {
        mainWindow.webContents.send('lan-chat-session-closed', { sessionId })
      }
    }

    // 从区块链加载历史消息
    chatManager.loadMessagesFromBlockchain()

    isLanChatEnabled = true
    console.log('[LanChat] 局域网聊天系统初始化完成')

    // 启动网络服务
    await p2pNetwork.start()
  } catch (error) {
    console.error('[LanChat] 初始化失败:', error)
    isLanChatEnabled = false
  }
}

/**
 * 启动局域网聊天
 */
async function startLanChat() {
  if (isLanChatEnabled) {
    console.log('[LanChat] 已经在运行')
    return { success: false, message: '已经在运行' }
  }
  await initLanChat()
  return { success: true, nodeId: blockchain?.nodeId }
}

/**
 * 停止局域网聊天
 */
async function stopLanChat() {
  if (!isLanChatEnabled) {
    return { success: false, message: '未运行' }
  }

  try {
    // 保存区块链
    if (blockchain && chainStorage) {
      await chainStorage.saveBlockchain(blockchain)
    }

    // 停止网络
    if (p2pNetwork) {
      await p2pNetwork.stop()
    }

    isLanChatEnabled = false
    console.log('[LanChat] 已停止')

    return { success: true }
  } catch (error) {
    console.error('[LanChat] 停止失败:', error)
    return { success: false, error: error.message }
  }
}

/**
 * 获取局域网聊天状态
 */
function getLanChatStatus() {
  if (!isLanChatEnabled) {
    return { enabled: false }
  }

  return {
    enabled: true,
    nodeId: blockchain.nodeId,
    nodeName: p2pNetwork.getNodeName(),
    network: p2pNetwork.getStats(),
    blockchain: blockchain.getStats(),
    storage: chainStorage ? chainStorage.getStats() : null,
    chat: chatManager ? chatManager.getSessionStats() : null,
  }
}

/**
 * 获取在线节点列表
 */
function getPeers() {
  if (!isLanChatEnabled || !p2pNetwork) {
    return []
  }
  return p2pNetwork.getPeers()
}

/**
 * 随机连接一个节点
 */
function connectRandomPeer() {
  if (!isLanChatEnabled || !p2pNetwork) {
    return { success: false, message: '局域网聊天未启动' }
  }

  const peer = p2pNetwork.getRandomPeer()
  if (!peer) {
    return { success: false, message: '没有可用的节点' }
  }

  const session = chatManager.createSession(peer.id, peer.name)
  chatManager.setActiveSession(session.id)

  return { success: true, peer, sessionId: session.id }
}

/**
 * 发送局域网聊天消息
 */
async function sendLanChatMessage(receiverId, content) {
  if (!isLanChatEnabled || !chatManager) {
    return { success: false, message: '局域网聊天未启动' }
  }

  try {
    const message = await chatManager.sendMessage(receiverId, content)

    // 挖矿并广播区块
    const mined = blockchain.minePendingTransactions()
    if (mined && p2pNetwork) {
      await chainStorage.saveBlock(mined.block)
      p2pNetwork.broadcastBlock(mined.block)
    }

    return { success: true, message }
  } catch (error) {
    console.error('[LanChat] 发送消息失败:', error)
    return { success: false, error: error.message }
  }
}

/**
 * 获取聊天会话列表
 */
function getChatSessions() {
  if (!isLanChatEnabled || !chatManager) {
    return []
  }
  return chatManager.getAllSessions()
}

/**
 * 获取指定会话的消息
 */
function getSessionMessages(sessionId) {
  if (!isLanChatEnabled || !chatManager) {
    return []
  }
  const session = chatManager.getSession(sessionId)
  return session ? session.getMessages() : []
}

/**
 * 创建聊天会话
 */
function createChatSession(peerId, peerName) {
  if (!isLanChatEnabled || !chatManager) {
    return { success: false, message: '局域网聊天未启动' }
  }

  const session = chatManager.createSession(peerId, peerName)
  return { success: true, session }
}

/**
 * 关闭聊天会话
 */
function closeChatSession(sessionId) {
  if (!isLanChatEnabled || !chatManager) {
    return { success: false, message: '局域网聊天未启动' }
  }

  const closed = chatManager.closeSession(sessionId)
  return { success: closed }
}

/**
 * 设置活跃会话
 */
function setActiveSession(sessionId) {
  if (!isLanChatEnabled || !chatManager) {
    return { success: false, message: '局域网聊天未启动' }
  }

  chatManager.setActiveSession(sessionId)
  return { success: true }
}

/**
 * 更新区块链配置
 */
async function updateChainConfig(updates) {
  if (chainConfig) {
    await chainConfig.import(JSON.stringify(updates))
    return { success: true, config: chainConfig.getAll() }
  }
  return { success: false, message: '配置未初始化' }
}

/**
 * 获取区块链配置
 */
function getChainConfig() {
  return chainConfig ? chainConfig.getAll() : null
}

let mainWindow
let tray
let moveDirection = 1 // 1 右 -1 左
let autoMoveInterval
let boundsSaveTimer = null

function createWindow() {
  // 读取窗口位置
  const storedBounds = store.get('windowBounds')
  mainWindow = new BrowserWindow({
    width: storedBounds?.width || 300,
    height: storedBounds?.height || 300,
    x: storedBounds?.x,
    y: storedBounds?.y,
    transparent: true,
    frame: false,
    resizable: false,
    alwaysOnTop: true,
    hasShadow: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      enableRemoteModule: false,
      nodeIntegration: false,
    },
  })

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'))

  // 仅在开发模式打开开发者工具（打包后不会打开）
  if (!app.isPackaged && process.env.NODE_ENV === 'development') {
    mainWindow.webContents.openDevTools({ mode: 'detach' })
  }

  // 启动时应用穿透状态
  if (petState.passThrough) {
    mainWindow.setIgnoreMouseEvents(true, { forward: true })
  }

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  // 监听移动/关闭保存位置（节流）
  const scheduleSaveBounds = () => {
    if (boundsSaveTimer) clearTimeout(boundsSaveTimer)
    boundsSaveTimer = setTimeout(() => {
      if (!mainWindow) return
      const b = mainWindow.getBounds()
      store.set('windowBounds', b)
    }, 400)
  }

  mainWindow.on('move', scheduleSaveBounds)
  mainWindow.on('close', () => {
    if (!mainWindow) return
    store.set('windowBounds', mainWindow.getBounds())
  })
}

function createTray() {
  // 简易的 tray 图标（使用 emoji 创建 dataURL）
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='64' height='64'><text x='50%' y='54%' font-size='48' text-anchor='middle' dominant-baseline='middle'>😺</text></svg>`
  const img = nativeImage.createFromDataURL(
    `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
  )
  tray = new Tray(img)
  tray.setToolTip('桌面宠物')
  updateTrayTitle()
  buildTrayMenu()
  console.log('[main] Tray 创建成功')
}

function buildTrayMenu() {
  const peers = getPeers()
  const peerCount = peers.length

  const lanChatLabel = isLanChatEnabled ? `局域网聊天 (已连接${peerCount}人)` : '局域网聊天 (关闭)'

  const contextMenu = Menu.buildFromTemplate([
    { label: `等级 Lv.${petState.level}`, enabled: false },
    { type: 'separator' },
    { label: '喂食', click: () => performAction('feed') },
    { label: '玩耍', click: () => performAction('play') },
    { label: '睡觉', click: () => performAction('sleep') },
    { type: 'separator' },
    {
      label: lanChatLabel,
      submenu: [
        { label: isLanChatEnabled ? '停止聊天' : '启动聊天', click: () => toggleLanChat() },
        { type: 'separator' },
        { label: '随机连接节点', click: () => connectRandomPeerFromMenu() },
        { type: 'separator' },
        ...peers.map(peer => ({
          label: peer.name,
          click: () => connectToPeer(peer.id, peer.name),
        })),
      ],
    },
    { type: 'separator' },
    { label: '设置', click: () => showSettings() },
    { label: '退出', click: () => app.quit() },
  ])
  tray.setContextMenu(contextMenu)
}

/**
 * 切换局域网聊天
 */
async function toggleLanChat() {
  if (isLanChatEnabled) {
    await stopLanChat()
  } else {
    await startLanChat()
  }
  buildTrayMenu()
}

/**
 * 从菜单随机连接节点
 */
function connectRandomPeerFromMenu() {
  const result = connectRandomPeer()
  if (result.success) {
    console.log(`[LanChat] 已连接到: ${result.peer.name}`)
    if (mainWindow) {
      mainWindow.webContents.send('show-lan-chat', { sessionId: result.sessionId })
    }
  } else {
    console.log('[LanChat]', result.message)
  }
  buildTrayMenu()
}

/**
 * 连接到指定节点
 */
function connectToPeer(peerId, peerName) {
  const result = createChatSession(peerId, peerName)
  if (result.success) {
    console.log(`[LanChat] 已创建会话: ${peerName}`)
    if (mainWindow) {
      mainWindow.webContents.send('show-lan-chat', { sessionId: result.session.id })
    }
  }
}

function updateTrayTitle() {
  if (!tray) return
  tray.setTitle(`🍖${petState.hunger} 😃${petState.mood}`)
  tray.setToolTip(`饱食:${petState.hunger} 心情:${petState.mood} 等级:${petState.level}`)
}

function performAction(action) {
  const beforeStatus = petState.status
  let next
  switch (action) {
    case 'feed':
      next = feed(petState)
      break
    case 'play':
      next = play(petState)
      break
    case 'sleep':
      next = sleepAction(petState)
      break
    default:
      return petState
  }
  // 保留 derivedMood + 设置动作描述
  petState = { ...normalizeState({ ...petState, ...next }), derivedMood: next.derivedMood }
  switch (action) {
    case 'feed':
      petState.lastAction = '喂食'
      petState.activity = '正在享用安抚碎片 🍖'
      break
    case 'play':
      petState.lastAction = '玩耍'
      petState.activity = '正在开心玩耍 🎮'
      break
    case 'sleep':
      petState.lastAction = '睡觉'
      petState.activity = '进入共鸣休眠状态 😴'
      break
  }
  // 根据状态变化控制自动移动
  if (beforeStatus !== petState.status) {
    // 停止自动移动的状态：睡觉、吃饭、玩耍
    const shouldStopMove = ['sleeping', 'eating', 'playing'].includes(petState.status)
    if (shouldStopMove) {
      stopAutoMove()
    } else {
      startAutoMove()
    }
  }
  broadcastState()
  persistState()
  updateTrayTitle()
  buildTrayMenu()
  return petState
}

// 经验计算已移动至核心纯函数中 (feed/play 内部处理)

function decayTick() {
  const previousStatus = petState.status
  const tickResult = applyTick(petState)
  petState = {
    ...normalizeState({ ...petState, ...tickResult }),
    derivedMood: tickResult.derivedMood,
  }

  // 根据状态更新活动描述
  switch (petState.status) {
    case 'sleeping':
      petState.activity = '休眠恢复能量 💤'
      break
    case 'eating':
      petState.activity = '正在享用安抚碎片 🍖'
      break
    case 'playing':
      petState.activity = '正在开心玩耍 🎮'
      break
    case 'foraging':
      petState.activity = '自主觅食中 🌿'
      break
    default:
      petState.activity = '漂浮游走，缓慢消耗能流'
  }

  // 处理状态变化的自动移动副作用
  if (previousStatus !== petState.status) {
    const shouldStopMove = ['sleeping', 'eating', 'playing'].includes(petState.status)
    if (shouldStopMove) {
      stopAutoMove()
    } else {
      startAutoMove()
    }
  }
  persistState()
  broadcastState()
  updateTrayTitle()
}

function persistState() {
  if (store) store.set('petState', petState)
}

function broadcastState() {
  if (mainWindow && mainWindow.webContents) {
    mainWindow.webContents.send('pet-state', petState)
  }
}

function startDecayLoop() {
  setInterval(decayTick, 60 * 1000) // 每分钟衰减一次
}

function startAutoMove() {
  stopAutoMove()
  const display = screen.getPrimaryDisplay()
  autoMoveInterval = setInterval(() => {
    if (!mainWindow) return
    // 静止状态（睡觉、吃饭、玩耍）不自动移动
    if (['sleeping', 'eating', 'playing'].includes(petState.status)) return
    const { x, y } = mainWindow.getBounds()
    const newX = x + 4 * moveDirection // 降低移动距离：8 -> 4
    // 屏幕边界检查
    if (newX + 300 > display.bounds.width - 10) moveDirection = -1
    if (newX < 10) moveDirection = 1
    petState.direction = moveDirection === 1 ? 'right' : 'left'
    mainWindow.setPosition(x + 4 * moveDirection, y)
    broadcastState() // 更新方向
  }, 1800) // 增加间隔：1200ms -> 1800ms
}

function stopAutoMove() {
  if (autoMoveInterval) clearInterval(autoMoveInterval)
  autoMoveInterval = null
}

function togglePassThrough() {
  petState.passThrough = !petState.passThrough
  if (mainWindow) {
    if (petState.passThrough) {
      console.log('[main] enable pass-through')
      mainWindow.setIgnoreMouseEvents(true, { forward: true })
    } else {
      console.log('[main] disable pass-through')
      mainWindow.setIgnoreMouseEvents(false)
    }
  }
  persistState()
  broadcastState()
}

// 聊天相关函数
async function chat(userMessage = '') {
  try {
    const response = await sendMessage(chatConfig, petState, userMessage)
    return { success: true, message: response }
  } catch (error) {
    console.error('[main] 聊天失败:', error)
    return { success: false, error: error.message }
  }
}

function updateChatConfig(newConfig) {
  chatConfig = saveApiConfig(newConfig)
  return chatConfig
}

function getChatConfig() {
  return {
    ...chatConfig,
    apiKey: chatConfig.apiKey ? '***已配置***' : '',
    configPath: getConfigPath(),
  }
}

function showSettings() {
  console.log('[main] showSettings 被调用')
  if (mainWindow && mainWindow.webContents) {
    mainWindow.webContents.send('show-settings')
    console.log('[main] 已发送 show-settings 事件')
  } else {
    console.error('[main] mainWindow 不存在或未就绪')
  }
}

// IPC
ipcMain.handle('perform-action', (_, action) => {
  performAction(action)
  return petState
})
ipcMain.handle('get-state', () => petState)
ipcMain.handle('move-window', (_, dx, dy) => {
  if (!mainWindow) return
  const { x, y } = mainWindow.getBounds()
  mainWindow.setPosition(x + dx, y + dy)
})
ipcMain.handle('get-display-bounds', () => screen.getPrimaryDisplay().bounds)
ipcMain.handle('toggle-pass-through', () => {
  togglePassThrough()
  return petState.passThrough
})
ipcMain.handle('chat', async (_, userMessage) => await chat(userMessage))
ipcMain.handle('update-chat-config', (_, config) => updateChatConfig(config))
ipcMain.handle('get-chat-config', () => getChatConfig())
ipcMain.on('quit-app', () => {
  console.log('[main] 收到退出请求')
  app.quit()
})

// 局域网聊天 IPC 处理器
ipcMain.handle('lan-chat-start', async () => await startLanChat())
ipcMain.handle('lan-chat-stop', async () => await stopLanChat())
ipcMain.handle('lan-chat-status', () => getLanChatStatus())
ipcMain.handle('lan-chat-peers', () => getPeers())
ipcMain.handle('lan-chat-connect-random', () => connectRandomPeer())
ipcMain.handle(
  'lan-chat-send-message',
  async (_, receiverId, content) => await sendLanChatMessage(receiverId, content)
)
ipcMain.handle('lan-chat-sessions', () => getChatSessions())
ipcMain.handle('lan-chat-session-messages', (_, sessionId) => getSessionMessages(sessionId))
ipcMain.handle('lan-chat-create-session', (_, peerId, peerName) =>
  createChatSession(peerId, peerName)
)
ipcMain.handle('lan-chat-close-session', (_, sessionId) => closeChatSession(sessionId))
ipcMain.handle('lan-chat-set-active-session', (_, sessionId) => setActiveSession(sessionId))
ipcMain.handle('lan-chat-config', () => getChainConfig())
ipcMain.handle('lan-chat-update-config', async (_, updates) => await updateChainConfig(updates))

app.whenReady().then(async () => {
  await initStore()
  createWindow()
  createTray()
  startDecayLoop()
  startAutoMove()

  // 注册全局快捷键：Cmd+Ctrl+8 切换穿透
  globalShortcut.register('CommandOrControl+Ctrl+8', () => {
    console.log('[main] global shortcut triggered: toggle pass-through')
    togglePassThrough()
  })

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  // macOS 上通常保持应用，其他平台则退出
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('will-quit', () => {
  // 注销所有快捷键
  globalShortcut.unregisterAll()

  // 保存区块链数据
  if (isLanChatEnabled && blockchain && chainStorage) {
    chainStorage.saveBlockchain(blockchain).catch(err => {
      console.error('[LanChat] 保存区块链失败:', err)
    })
  }
})
