// 宠物前端动画与交互逻辑 (Canvas 动画版本)
console.log('[pet.js] script start')
const petEl = document.getElementById('pet')
const canvas = document.getElementById('pet-canvas')
console.log('[pet.js] elements:', { petEl, canvas })
// 使用全局挂载的 AnimationEngine（因渲染层禁用 nodeIntegration）
console.log('[pet.js] globals:', {
  AnimationEngine: window.AnimationEngine,
  makeAerialCat: window.makeAerialCat,
})
if (!window.AnimationEngine) {
  console.warn('[pet] AnimationEngine 未找到，回退到静态 SVG 模式')
} // 定义帧序列（占位实现，可后续替换为外部 sprite）

let engine = null
if (window.AnimationEngine) {
  engine = new window.AnimationEngine(canvas, { fpsActive: 2, fpsSleep: 1 })
  window.__petEngineRefs.push(engine)
  engine.define(
    'idle',
    [window.makeAerialCat('neutral', 0), window.makeAerialCat('neutral', 15)],
    1200
  )
  engine.define(
    'walk',
    [window.makeAerialCat('joyful', 0), window.makeAerialCat('joyful', 10)],
    1000
  )

  // 睡觉专用动画：更慢的呼吸节奏，使用疲惫姿态
  engine.define(
    'sleep',
    [
      window.makeAerialCat('exhausted', 0),
      window.makeAerialCat('exhausted', 5),
      window.makeAerialCat('exhausted', 10),
      window.makeAerialCat('exhausted', 5),
    ],
    2000
  ) // 更慢的帧率，模拟平稳呼吸

  engine.define(
    'ecstatic',
    [
      window.makeAerialCat('ecstatic', 0),
      window.makeAerialCat('ecstatic', 8),
      window.makeAerialCat('ecstatic', 16),
    ],
    900
  )
  engine.define(
    'exhausted',
    [window.makeAerialCat('exhausted', 0), window.makeAerialCat('exhausted', 15)],
    1400
  )
  engine.define(
    'restless',
    [window.makeAerialCat('restless', 0), window.makeAerialCat('restless', 10)],
    1000
  )
  engine.define(
    'anxious',
    [window.makeAerialCat('anxious', 0), window.makeAerialCat('anxious', 12)],
    1000
  )
  console.log('[pet] 动画序列已定义')
}
let currentSeq = 'idle'
function playSeq(key) {
  if (!engine) return // 回退模式不执行
  if (currentSeq === key) return
  currentSeq = key
  petEl.className = `pet ${key}`
  engine.play(key)
}

// 根据状态派生动画 key
function selectAnimation(state) {
  if (!engine) return null
  // 优先判断过程状态
  if (state.status === 'sleeping') return 'sleep'
  if (state.status === 'eating') return 'idle' // 吃饭时保持静止
  if (state.status === 'playing') return 'ecstatic' // 玩耍时用欢快动画
  if (state.status === 'foraging') return 'walk' // 觅食时走动

  // 根据情绪选择动画
  switch (state.derivedMood) {
    case 'ecstatic':
      return 'ecstatic'
    case 'exhausted':
      return 'exhausted'
    case 'restless':
      return 'restless'
    case 'anxious':
      return 'anxious'
  }
  return state.direction === 'left' || state.direction === 'right' ? 'walk' : 'idle'
}

if (engine) engine.play('idle')
else {
  // 回退：显示一个简单 emoji 占位
  const fallback = document.createElement('div')
  fallback.textContent = '😺'
  fallback.style.fontSize = '72px'
  fallback.style.lineHeight = '128px'
  fallback.style.textAlign = 'center'
  fallback.style.width = '128px'
  fallback.style.height = '128px'
  petEl.appendChild(fallback)
}

// 拖动实现（窗口跟随移动）
let draggingWindow = false
let lastScreenX = 0
let lastScreenY = 0
let passThroughActive = false // 由状态更新同步（主进程持久化）

petEl.addEventListener('mousedown', e => {
  if (passThroughActive) return // 穿透模式禁止拖动
  draggingWindow = true
  lastScreenX = e.screenX
  lastScreenY = e.screenY
})

document.addEventListener('mousemove', e => {
  if (!draggingWindow) return
  const dx = e.screenX - lastScreenX
  const dy = e.screenY - lastScreenY
  lastScreenX = e.screenX
  lastScreenY = e.screenY
  if (dx !== 0 || dy !== 0) {
    window.petAPI.moveWindow(dx, dy)
  }
})

document.addEventListener('mouseup', () => {
  draggingWindow = false
})

// 状态展示面板
const panel = document.createElement('div')
panel.style.position = 'absolute'
panel.style.left = '0'
panel.style.top = '135px'
panel.style.fontSize = '12px'
panel.style.background = 'rgba(0,0,0,0.35)'
panel.style.color = '#fff'
panel.style.padding = '4px 6px'
panel.style.borderRadius = '6px'
panel.style.fontFamily = 'sans-serif'
panel.style.lineHeight = '1.3'
panel.style.pointerEvents = 'none'
panel.style.maxWidth = '260px'
panel.style.whiteSpace = 'normal'
panel.style.wordBreak = 'break-word'
petEl.appendChild(panel)

function moodText(derivedMood) {
  switch (derivedMood) {
    case 'ecstatic':
      return '情绪晶格高速共鸣 (极乐)'
    case 'joyful':
      return '能流充盈 (愉快)'
    case 'restless':
      return '能量尚可但饱食度偏低 (不安)'
    case 'anxious':
      return '饱食度极低且能量不足 (焦虑)'
    case 'exhausted':
      return '能量几乎枯竭 (疲惫)'
    default:
      return '情绪频谱稳定 (中性)'
  }
}

function renderPanel(state) {
  const moodLine =
    moodText(state.derivedMood) + (state.lastAction ? ` | 最近: ${state.lastAction}` : '')
  const activityLine = state.activity ? state.activity : ''
  panel.innerHTML =
    `🍖${state.hunger} 😃${state.mood} ⚡${state.energy}<br/>🧼${state.cleanliness} ❤️${state.health} Lv.${state.level}` +
    `<br/><span style='opacity:.85'>${moodLine}</span>` +
    (activityLine ? `<br/><span style='opacity:.7'>${activityLine}</span>` : '')
}

// 右键菜单
const menu = document.createElement('div')
menu.style.position = 'fixed'
menu.style.background = 'rgba(30,30,30,0.9)'
menu.style.color = '#fff'
menu.style.fontSize = '13px'
menu.style.border = '1px solid #444'
menu.style.borderRadius = '8px'
menu.style.padding = '4px 0'
menu.style.display = 'none'
menu.style.minWidth = '120px'
menu.style.zIndex = '9999'
menu.style.backdropFilter = 'blur(6px)'
document.body.appendChild(menu)

const actions = [
  { key: 'feed', label: '喂食 🍖' },
  { key: 'play', label: '玩耍 🎮' },
  { key: 'sleep', label: '睡觉 😴' },
]

let passThroughItem = null
const PASS_THROUGH_OPACITY = 0.45

actions.forEach(a => {
  const item = document.createElement('div')
  item.textContent = a.label
  item.style.padding = '6px 14px'
  item.style.cursor = 'pointer'
  item.addEventListener('mouseenter', () => (item.style.background = '#555'))
  item.addEventListener('mouseleave', () => (item.style.background = 'transparent'))
  item.addEventListener('click', async () => {
    hideMenu()
    await window.petAPI.performAction(a.key)
  })
  menu.appendChild(item)
})

menu.appendChild(document.createElement('hr')).style.border = 'none'
menu.lastChild.style.height = '1px'
menu.lastChild.style.background = '#444'

passThroughItem = document.createElement('div')
passThroughItem.style.padding = '6px 14px'
passThroughItem.style.cursor = 'pointer'
passThroughItem.addEventListener('mouseenter', () => (passThroughItem.style.background = '#555'))
passThroughItem.addEventListener(
  'mouseleave',
  () => (passThroughItem.style.background = 'transparent')
)
passThroughItem.addEventListener('click', async () => {
  hideMenu()
  await window.petAPI.togglePassThrough()
})
menu.appendChild(passThroughItem)

// 添加聊天选项
const chatItem = document.createElement('div')
chatItem.textContent = '跟我说话 💬'
chatItem.style.padding = '6px 14px'
chatItem.style.cursor = 'pointer'
chatItem.addEventListener('mouseenter', () => (chatItem.style.background = '#555'))
chatItem.addEventListener('mouseleave', () => (chatItem.style.background = 'transparent'))

chatItem.addEventListener('click', () => {
  hideMenu()
  openChatPanel()
})
menu.appendChild(chatItem)

// 添加局域网聊天选项
const lanChatItem = document.createElement('div')
lanChatItem.textContent = '局域网聊天 🔗'
lanChatItem.style.padding = '6px 14px'
lanChatItem.style.cursor = 'pointer'
lanChatItem.addEventListener('mouseenter', () => (lanChatItem.style.background = '#555'))
lanChatItem.addEventListener('mouseleave', () => (lanChatItem.style.background = 'transparent'))
lanChatItem.addEventListener('click', async () => {
  hideMenu()
  if (window.openLanChatPanel) {
    window.openLanChatPanel()
  }
})
menu.appendChild(lanChatItem)

// 添加设置选项
const settingsItem = document.createElement('div')
settingsItem.textContent = '设置 ⚙️'
settingsItem.style.padding = '6px 14px'
settingsItem.style.cursor = 'pointer'
settingsItem.addEventListener('mouseenter', () => (settingsItem.style.background = '#555'))
settingsItem.addEventListener('mouseleave', () => (settingsItem.style.background = 'transparent'))
settingsItem.addEventListener('click', () => {
  hideMenu()
  // 触发设置面板显示
  const event = new CustomEvent('open-settings')
  document.dispatchEvent(event)
})
menu.appendChild(settingsItem)

// 添加分隔线
const separator = document.createElement('hr')
separator.style.border = 'none'
separator.style.height = '1px'
separator.style.background = '#444'
separator.style.margin = '4px 0'
menu.appendChild(separator)

// 添加退出选项
const quitItem = document.createElement('div')
quitItem.textContent = '沉寂 💤'
quitItem.style.padding = '6px 14px'
quitItem.style.cursor = 'pointer'
quitItem.addEventListener('mouseenter', () => (quitItem.style.background = '#555'))
quitItem.addEventListener('mouseleave', () => (quitItem.style.background = 'transparent'))
quitItem.addEventListener('click', () => {
  hideMenu()
  if (window.petAPI && window.petAPI.quit) {
    window.petAPI.quit()
  }
})
menu.appendChild(quitItem)

function showMenu(x, y) {
  menu.style.display = 'block'

  // 获取菜单尺寸
  const menuRect = menu.getBoundingClientRect()
  const windowWidth = window.innerWidth
  const windowHeight = window.innerHeight

  // 确保菜单不会超出窗口边界
  let finalX = x
  let finalY = y

  if (x + menuRect.width > windowWidth) {
    finalX = windowWidth - menuRect.width - 5
  }

  if (y + menuRect.height > windowHeight) {
    finalY = windowHeight - menuRect.height - 5
  }

  menu.style.left = finalX + 'px'
  menu.style.top = finalY + 'px'
}

function hideMenu() {
  menu.style.display = 'none'
}

document.addEventListener('click', _e => {
  if (menu.style.display === 'block') hideMenu()
})

petEl.addEventListener('contextmenu', e => {
  e.preventDefault()
  showMenu(e.clientX, e.clientY)
})

// 聊天气泡
const chatBubble = document.createElement('div')
chatBubble.style.position = 'absolute'
chatBubble.style.left = '140px'
chatBubble.style.top = '20px'
chatBubble.style.maxWidth = '200px'
chatBubble.style.minWidth = '80px'
chatBubble.style.background = 'rgba(255, 255, 255, 0.95)'
chatBubble.style.color = '#333'
chatBubble.style.padding = '10px 14px'
chatBubble.style.borderRadius = '12px'
chatBubble.style.fontSize = '13px'
chatBubble.style.lineHeight = '1.5'
chatBubble.style.boxShadow = '0 2px 8px rgba(0,0,0,0.15)'
chatBubble.style.display = 'none'
chatBubble.style.pointerEvents = 'none'
chatBubble.style.wordBreak = 'break-word'
chatBubble.style.whiteSpace = 'normal'
chatBubble.style.wordWrap = 'break-word'
chatBubble.style.fontFamily = 'sans-serif'
chatBubble.style.zIndex = '1000'
chatBubble.style.writingMode = 'horizontal-tb'
chatBubble.style.textOrientation = 'mixed'
petEl.appendChild(chatBubble)

let chatBubbleTimer = null

// 聊天输入面板
const chatPanel = document.createElement('div')
chatPanel.style.position = 'fixed'
chatPanel.style.left = '20px'
chatPanel.style.top = '20px'
chatPanel.style.width = '240px'
chatPanel.style.background = 'rgba(20,20,30,0.92)'
chatPanel.style.border = '1px solid rgba(255,255,255,0.12)'
chatPanel.style.borderRadius = '12px'
chatPanel.style.padding = '12px'
chatPanel.style.display = 'none'
chatPanel.style.flexDirection = 'column'
chatPanel.style.gap = '8px'
chatPanel.style.color = '#fff'
chatPanel.style.fontFamily = 'sans-serif'
chatPanel.style.fontSize = '13px'
chatPanel.style.boxShadow = '0 10px 30px rgba(0,0,0,0.28)'
chatPanel.style.zIndex = '900'

const chatTitle = document.createElement('div')
chatTitle.textContent = '和浮灵聊聊'
chatTitle.style.fontWeight = '600'
chatPanel.appendChild(chatTitle)

const chatForm = document.createElement('form')
chatForm.style.display = 'flex'
chatForm.style.flexDirection = 'column'
chatForm.style.gap = '8px'
chatPanel.appendChild(chatForm)

const chatInput = document.createElement('textarea')
chatInput.rows = 3
chatInput.placeholder = '输入想说的话...'
chatInput.style.resize = 'none'
chatInput.style.borderRadius = '8px'
chatInput.style.border = '1px solid rgba(255,255,255,0.2)'
chatInput.style.padding = '8px'
chatInput.style.fontSize = '13px'
chatInput.style.fontFamily = 'inherit'
chatInput.style.background = 'rgba(255,255,255,0.08)'
chatInput.style.color = '#fff'
chatForm.appendChild(chatInput)
chatInput.addEventListener('keydown', event => {
  if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
    event.preventDefault()
    chatForm.requestSubmit()
  }
})

const quickReplySection = document.createElement('div')
quickReplySection.style.display = 'flex'
quickReplySection.style.flexWrap = 'wrap'
quickReplySection.style.gap = '6px'
quickReplySection.style.marginTop = '4px'

const quickReplies = [
  '浮灵，今天感觉怎么样？',
  '给我一点鼓励吧！',
  '讲个浮岛上的趣事',
  '提醒我放松一下~',
]

quickReplies.forEach(text => {
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.textContent = text
  btn.style.border = '1px solid rgba(255,255,255,0.2)'
  btn.style.background = 'rgba(255,255,255,0.08)'
  btn.style.color = '#fff'
  btn.style.borderRadius = '14px'
  btn.style.padding = '4px 10px'
  btn.style.fontSize = '12px'
  btn.style.cursor = 'pointer'
  btn.addEventListener('click', () => {
    chatInput.value = text
    chatInput.focus()
  })
  quickReplySection.appendChild(btn)
})

chatForm.appendChild(quickReplySection)

const chatActions = document.createElement('div')
chatActions.style.display = 'flex'
chatActions.style.gap = '8px'
chatActions.style.justifyContent = 'flex-end'
chatForm.appendChild(chatActions)

const cancelBtn = document.createElement('button')
cancelBtn.type = 'button'
cancelBtn.textContent = '取消'
cancelBtn.style.background = 'transparent'
cancelBtn.style.border = 'none'
cancelBtn.style.color = 'rgba(255,255,255,0.7)'
cancelBtn.style.cursor = 'pointer'
cancelBtn.addEventListener('click', () => closeChatPanel())
chatActions.appendChild(cancelBtn)

const sendBtn = document.createElement('button')
sendBtn.type = 'submit'
sendBtn.textContent = '发送'
sendBtn.style.background = '#5c7cfa'
sendBtn.style.border = 'none'
sendBtn.style.color = '#fff'
sendBtn.style.padding = '6px 14px'
sendBtn.style.borderRadius = '6px'
sendBtn.style.cursor = 'pointer'
chatActions.appendChild(sendBtn)

petEl.appendChild(chatPanel)

function openChatPanel(prefill = '') {
  chatInput.value = prefill
  chatPanel.style.display = 'flex'
  setTimeout(() => chatInput.focus(), 0)
}

function closeChatPanel() {
  chatPanel.style.display = 'none'
}

function showChatBubble(message, duration = 5000) {
  chatBubble.textContent = message
  chatBubble.style.display = 'block'

  if (chatBubbleTimer) clearTimeout(chatBubbleTimer)
  chatBubbleTimer = setTimeout(() => {
    chatBubble.style.display = 'none'
  }, duration)
}

let chatBusy = false

function setChatBusy(isBusy) {
  chatBusy = isBusy
  chatInput.disabled = isBusy
  sendBtn.disabled = isBusy
  sendBtn.textContent = isBusy ? '发送中…' : '发送'
}

async function triggerChat(userMessage = '') {
  const message = userMessage.trim()
  if (chatBusy) return
  setChatBusy(true)
  if (message) {
    showChatBubble(`你：「${message}」\n浮灵思考中...`, 30000)
  } else {
    showChatBubble('浮灵思考中...', 30000)
  }

  let success = false
  try {
    const result = await window.petAPI.chat(message)
    if (result.success) {
      showChatBubble(result.message, 8000)
      success = true
    } else {
      showChatBubble(`呜... ${result.error}`, 5000)
    }
  } catch (error) {
    showChatBubble('哎呀，我说不出话了...', 3000)
    console.error('[pet] 聊天失败:', error)
  } finally {
    setChatBusy(false)
    if (success) {
      chatInput.value = ''
    } else if (!message) {
      chatInput.value = ''
    } else {
      chatInput.value = message
    }
    setTimeout(() => chatInput.focus(), 0)
  }
}

chatForm.addEventListener('submit', async e => {
  e.preventDefault()
  await triggerChat(chatInput.value)
})

document.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    closeChatPanel()
  }
})

// 双击触发聊天
petEl.addEventListener('dblclick', e => {
  e.preventDefault()
  triggerChat('')
})

// IPC 状态更新监听
window.petAPI.onState(state => {
  renderPanel(state)
  updatePassThroughLabel(state.passThrough)
  applyDirection(state.direction)
  applySleep(state.status === 'sleeping')
  passThroughActive = !!state.passThrough
})

// 初始加载状态
;(async () => {
  const s = await window.petAPI.getState()
  renderPanel(s)
  updatePassThroughLabel(s.passThrough)
  applyDirection(s.direction)
  applySleep(s.status === 'sleeping')
  passThroughActive = !!s.passThrough
})()

function updatePassThroughLabel(isOn) {
  passThroughItem.textContent = isOn ? '关闭穿透 ⛔' : '开启穿透 🌀'
  applyPassThrough(isOn)
}

function applyPassThrough(isOn) {
  // 降低整体不透明度，以便更好地融入桌面
  petEl.style.opacity = isOn ? PASS_THROUGH_OPACITY : 1
}

function applyDirection(dir) {
  if (!dir) return
  petEl.classList.toggle('direction-left', dir === 'left')
}

function applySleep(isSleeping) {
  if (engine) engine.setSleepMode(isSleeping)
}

// 初始化已在 engine.play('idle') 完成

// 在状态更新回调中增加动画选择
// (保持已有调用方式，已在上面绑定，这里不改原 expose，只添加逻辑在现有监听内)
// 由于我们已注册一次 onState，上面代码段即可，这里补充在现有 listener 内：
// 直接覆盖之前注册的回调：
window.petAPI.onState(state => {
  renderPanel(state)
  updatePassThroughLabel(state.passThrough)
  applyDirection(state.direction)
  applySleep(state.status === 'sleeping')
  passThroughActive = !!state.passThrough
  const seq = selectAnimation(state)
  if (seq) playSeq(seq)
})
;(async () => {
  const s = await window.petAPI.getState()
  renderPanel(s)
  updatePassThroughLabel(s.passThrough)
  applyDirection(s.direction)
  applySleep(s.status === 'sleeping')
  passThroughActive = !!s.passThrough
  const seq = selectAnimation(s)
  if (seq) playSeq(seq)
  console.log('[pet] 初始状态加载完成')
})()

// === 设置面板逻辑 ===
// 等待 DOM 加载完成后初始化
document.addEventListener('DOMContentLoaded', () => {
  const settingsPanel = document.getElementById('settings-panel')
  const apiKeyInput = document.getElementById('api-key')
  const baseUrlInput = document.getElementById('base-url')
  const modelInput = document.getElementById('model')
  const saveBtn = document.getElementById('save-config')
  const cancelBtn = document.getElementById('cancel-config')
  const statusDiv = document.getElementById('config-status')

  if (!settingsPanel || !apiKeyInput || !baseUrlInput || !modelInput) {
    console.warn('[settings] 设置面板元素未找到')
    return
  }

  function showSettings() {
    settingsPanel.classList.remove('hidden')
    loadCurrentConfig()
  }

  function hideSettings() {
    settingsPanel.classList.add('hidden')
    statusDiv.textContent = ''
    statusDiv.className = 'config-status'
  }

  async function loadCurrentConfig() {
    try {
      const config = await window.petAPI.getChatConfig()
      apiKeyInput.value = config.apiKey === '***已配置***' ? '' : config.apiKey
      baseUrlInput.value = config.baseURL || ''
      modelInput.value = config.model || ''
    } catch (e) {
      console.error('[settings] 加载配置失败:', e)
    }
  }

  async function saveConfig() {
    const config = {
      apiKey: apiKeyInput.value.trim(),
      baseURL: baseUrlInput.value.trim(),
      model: modelInput.value.trim(),
    }

    if (!config.apiKey) {
      statusDiv.textContent = '请输入 API Key'
      statusDiv.className = 'config-status error'
      return
    }

    try {
      await window.petAPI.updateChatConfig(config)
      statusDiv.textContent = '保存成功！'
      statusDiv.className = 'config-status success'
      setTimeout(() => hideSettings(), 1500)
    } catch (e) {
      statusDiv.textContent = '保存失败: ' + e.message
      statusDiv.className = 'config-status error'
    }
  }

  saveBtn.addEventListener('click', saveConfig)
  cancelBtn.addEventListener('click', hideSettings)

  // 监听来自主进程的显示设置事件
  if (window.petAPI && window.petAPI.onShowSettings) {
    window.petAPI.onShowSettings(() => {
      showSettings()
    })
  }

  // 监听来自右键菜单的显示设置事件
  document.addEventListener('open-settings', () => {
    showSettings()
  })
})

// === 局域网聊天面板逻辑 ===
;(function initLanChat() {
  // 局域网聊天面板
  const lanChatPanel = document.createElement('div')
  lanChatPanel.id = 'lan-chat-panel'
  lanChatPanel.style.position = 'fixed'
  lanChatPanel.style.left = '20px'
  lanChatPanel.style.top = '20px'
  lanChatPanel.style.width = '380px'
  lanChatPanel.style.height = '480px'
  lanChatPanel.style.background = 'rgba(20,20,30,0.95)'
  lanChatPanel.style.border = '1px solid rgba(255,255,255,0.12)'
  lanChatPanel.style.borderRadius = '12px'
  lanChatPanel.style.display = 'none'
  lanChatPanel.style.flexDirection = 'column'
  lanChatPanel.style.boxShadow = '0 10px 40px rgba(0,0,0,0.4)'
  lanChatPanel.style.zIndex = '950'
  lanChatPanel.style.color = '#fff'
  lanChatPanel.style.fontFamily = 'sans-serif'
  document.body.appendChild(lanChatPanel)

  // 面板头部
  const header = document.createElement('div')
  header.style.display = 'flex'
  header.style.justifyContent = 'space-between'
  header.style.alignItems = 'center'
  header.style.padding = '12px 16px'
  header.style.borderBottom = '1px solid rgba(255,255,255,0.1)'
  lanChatPanel.appendChild(header)

  const headerLeft = document.createElement('div')
  header.appendChild(headerLeft)

  const title = document.createElement('h3')
  title.textContent = '局域网聊天'
  title.style.margin = '0'
  title.style.fontSize = '16px'
  title.style.fontWeight = '600'
  headerLeft.appendChild(title)

  const statusBadge = document.createElement('span')
  statusBadge.textContent = '未连接'
  statusBadge.style.fontSize = '11px'
  statusBadge.style.padding = '2px 8px'
  statusBadge.style.borderRadius = '10px'
  statusBadge.style.marginLeft = '8px'
  statusBadge.style.background = 'rgba(255,100,100,0.2)'
  statusBadge.style.color = '#ff6b6b'
  headerLeft.appendChild(statusBadge)

  const headerRight = document.createElement('div')
  headerRight.style.display = 'flex'
  headerRight.style.gap = '8px'
  header.appendChild(headerRight)

  const minimizeBtn = createIconButton('−', () => toggleLanChatMinimize())
  headerRight.appendChild(minimizeBtn)

  const closeBtn = createIconButton('×', closeLanChatPanel)
  closeBtn.style.color = '#ff6b6b'
  headerRight.appendChild(closeBtn)

  // 面板主体
  const body = document.createElement('div')
  body.id = 'lan-chat-body'
  body.style.flex = '1'
  body.style.display = 'flex'
  body.style.flexDirection = 'column'
  body.style.overflow = 'hidden'
  lanChatPanel.appendChild(body)

  // 选项卡
  const tabs = document.createElement('div')
  tabs.style.display = 'flex'
  tabs.style.borderBottom = '1px solid rgba(255,255,255,0.1)'
  body.appendChild(tabs)

  const tabNames = ['会话', '节点']
  const tabContents = []

  tabNames.forEach((name, index) => {
    const tab = document.createElement('button')
    tab.textContent = name
    tab.style.flex = '1'
    tab.style.padding = '12px'
    tab.style.background = 'transparent'
    tab.style.border = 'none'
    tab.style.color = 'rgba(255,255,255,0.6)'
    tab.style.cursor = 'pointer'
    tab.style.borderBottom = index === 0 ? '2px solid #5c7cfa' : '2px solid transparent'
    tab.style.transition = 'all 0.2s'

    tab.addEventListener('click', () => {
      tabs.querySelectorAll('button').forEach(b => {
        b.style.borderBottom = '2px solid transparent'
        b.style.color = 'rgba(255,255,255,0.6)'
      })
      tab.style.borderBottom = '2px solid #5c7cfa'
      tab.style.color = '#fff'
      tabContents.forEach((content, i) => {
        content.style.display = i === index ? 'block' : 'none'
      })
    })

    tabs.appendChild(tab)
  })

  // 会话列表内容
  const sessionsContent = document.createElement('div')
  sessionsContent.id = 'sessions-content'
  sessionsContent.style.flex = '1'
  sessionsContent.style.overflow = 'auto'
  sessionsContent.style.padding = '12px'
  body.appendChild(sessionsContent)
  tabContents.push(sessionsContent)

  // 节点列表内容
  const peersContent = document.createElement('div')
  peersContent.id = 'peers-content'
  peersContent.style.flex = '1'
  peersContent.style.overflow = 'auto'
  peersContent.style.padding = '12px'
  peersContent.style.display = 'none'
  body.appendChild(peersContent)
  tabContents.push(peersContent)

  // 底部操作区
  const footer = document.createElement('div')
  footer.style.padding = '12px'
  footer.style.borderTop = '1px solid rgba(255,255,255,0.1)'
  body.appendChild(footer)

  const actionButtons = document.createElement('div')
  actionButtons.style.display = 'flex'
  actionButtons.style.gap = '8px'
  footer.appendChild(actionButtons)

  const startBtn = document.createElement('button')
  startBtn.textContent = '启动服务'
  startBtn.style.flex = '1'
  startBtn.style.padding = '8px 16px'
  startBtn.style.background = '#5c7cfa'
  startBtn.style.border = 'none'
  startBtn.style.color = '#fff'
  startBtn.style.borderRadius = '6px'
  startBtn.style.cursor = 'pointer'
  startBtn.addEventListener('click', toggleLanChatService)
  actionButtons.appendChild(startBtn)

  const randomConnectBtn = document.createElement('button')
  randomConnectBtn.textContent = '随机连接'
  randomConnectBtn.style.padding = '8px 16px'
  randomConnectBtn.style.background = 'rgba(255,255,255,0.1)'
  randomConnectBtn.style.border = 'none'
  randomConnectBtn.style.color = '#fff'
  randomConnectBtn.style.borderRadius = '6px'
  randomConnectBtn.style.cursor = 'pointer'
  randomConnectBtn.disabled = true
  randomConnectBtn.addEventListener('click', connectRandomPeer)
  actionButtons.appendChild(randomConnectBtn)

  // 状态变量
  let isRunning = false
  let currentSessions = []
  let currentPeers = []
  let _currentChatSessionId = null

  // 打开面板
  function openLanChatPanel() {
    lanChatPanel.style.display = 'flex'
    refreshStatus()
  }

  // 关闭面板
  function closeLanChatPanel() {
    lanChatPanel.style.display = 'none'
  }

  // 最小化面板
  function toggleLanChatMinimize() {
    const body = document.getElementById('lan-chat-body')
    if (body.style.display === 'none') {
      body.style.display = 'flex'
    } else {
      body.style.display = 'none'
    }
  }

  // 切换服务状态
  async function toggleLanChatService() {
    try {
      if (isRunning) {
        await window.petAPI.lanChatStop()
        isRunning = false
        startBtn.textContent = '启动服务'
        startBtn.style.background = '#5c7cfa'
        randomConnectBtn.disabled = true
        statusBadge.textContent = '未连接'
        statusBadge.style.background = 'rgba(255,100,100,0.2)'
        statusBadge.style.color = '#ff6b6b'
      } else {
        const result = await window.petAPI.lanChatStart()
        if (result.success) {
          isRunning = true
          startBtn.textContent = '停止服务'
          startBtn.style.background = '#ff6b6b'
          randomConnectBtn.disabled = false
          statusBadge.textContent = '已连接'
          statusBadge.style.background = 'rgba(100,255,150,0.2)'
          statusBadge.style.color = '#4ade80'
        }
      }
      refreshStatus()
    } catch (error) {
      console.error('[LanChat] 切换服务失败:', error)
    }
  }

  // 随机连接节点
  async function connectRandomPeer() {
    try {
      const result = await window.petAPI.lanChatConnectRandom()
      if (result.success) {
        refreshSessions()
        openChatSession(result.sessionId)
      } else {
        alert(result.message || '连接失败')
      }
    } catch (error) {
      console.error('[LanChat] 随机连接失败:', error)
    }
  }

  // 刷新状态
  async function refreshStatus() {
    try {
      const status = await window.petAPI.lanChatStatus()
      isRunning = status.enabled
      if (isRunning) {
        startBtn.textContent = '停止服务'
        startBtn.style.background = '#ff6b6b'
        randomConnectBtn.disabled = false
        statusBadge.textContent = `已连接 (${status.network?.peerCount || 0})`
        statusBadge.style.background = 'rgba(100,255,150,0.2)'
        statusBadge.style.color = '#4ade80'
      } else {
        startBtn.textContent = '启动服务'
        startBtn.style.background = '#5c7cfa'
        randomConnectBtn.disabled = true
        statusBadge.textContent = '未连接'
        statusBadge.style.background = 'rgba(255,100,100,0.2)'
        statusBadge.style.color = '#ff6b6b'
      }
      refreshSessions()
      refreshPeers()
    } catch (error) {
      console.error('[LanChat] 刷新状态失败:', error)
    }
  }

  // 刷新会话列表
  async function refreshSessions() {
    try {
      const sessions = await window.petAPI.lanChatSessions()
      currentSessions = sessions
      renderSessions()
    } catch (error) {
      console.error('[LanChat] 刷新会话失败:', error)
    }
  }

  // 刷新节点列表
  async function refreshPeers() {
    try {
      const peers = await window.petAPI.lanChatPeers()
      currentPeers = peers
      renderPeers()
    } catch (error) {
      console.error('[LanChat] 刷新节点失败:', error)
    }
  }

  // 渲染会话列表
  function renderSessions() {
    sessionsContent.innerHTML = ''
    if (currentSessions.length === 0) {
      sessionsContent.innerHTML =
        '<div style="text-align:center;color:rgba(255,255,255,0.5);padding:20px;">暂无会话</div>'
      return
    }

    currentSessions.forEach(session => {
      const item = document.createElement('div')
      item.style.display = 'flex'
      item.style.alignItems = 'center'
      item.style.padding = '10px'
      item.style.background = 'rgba(255,255,255,0.05)'
      item.style.borderRadius = '8px'
      item.style.cursor = 'pointer'
      item.style.marginBottom = '8px'

      const avatar = document.createElement('div')
      avatar.textContent = session.peerName?.substring(0, 2) || '??'
      avatar.style.width = '36px'
      avatar.style.height = '36px'
      avatar.style.borderRadius = '50%'
      avatar.style.background = '#5c7cfa'
      avatar.style.display = 'flex'
      avatar.style.alignItems = 'center'
      avatar.style.justifyContent = 'center'
      avatar.style.fontSize = '14px'
      avatar.style.fontWeight = '600'
      avatar.style.marginRight = '12px'
      item.appendChild(avatar)

      const info = document.createElement('div')
      info.style.flex = '1'
      info.style.overflow = 'hidden'

      const name = document.createElement('div')
      name.textContent = session.peerName || '未知节点'
      name.style.fontWeight = '600'
      name.style.fontSize = '14px'
      info.appendChild(name)

      const lastMsg = document.createElement('div')
      const lastMessage = session.messages?.[session.messages.length - 1]
      lastMsg.textContent = lastMessage ? lastMessage.content.substring(0, 20) + '...' : '暂无消息'
      lastMsg.style.fontSize = '12px'
      lastMsg.style.color = 'rgba(255,255,255,0.6)'
      lastMsg.style.overflow = 'hidden'
      lastMsg.style.textOverflow = 'ellipsis'
      lastMsg.style.whiteSpace = 'nowrap'
      info.appendChild(lastMsg)

      item.appendChild(info)

      item.addEventListener('click', () => {
        openChatSession(session.id)
      })

      sessionsContent.appendChild(item)
    })
  }

  // 渲染节点列表
  function renderPeers() {
    peersContent.innerHTML = ''
    if (currentPeers.length === 0) {
      peersContent.innerHTML =
        '<div style="text-align:center;color:rgba(255,255,255,0.5);padding:20px;">暂无在线节点</div>'
      return
    }

    currentPeers.forEach(peer => {
      const item = document.createElement('div')
      item.style.display = 'flex'
      item.style.alignItems = 'center'
      item.style.padding = '10px'
      item.style.background = 'rgba(255,255,255,0.05)'
      item.style.borderRadius = '8px'
      item.style.marginBottom = '8px'

      const avatar = document.createElement('div')
      avatar.textContent = peer.name?.substring(0, 2) || '??'
      avatar.style.width = '36px'
      avatar.style.height = '36px'
      avatar.style.borderRadius = '50%'
      avatar.style.background = '#4ade80'
      avatar.style.display = 'flex'
      avatar.style.alignItems = 'center'
      avatar.style.justifyContent = 'center'
      avatar.style.fontSize = '14px'
      avatar.style.fontWeight = '600'
      avatar.style.marginRight = '12px'
      item.appendChild(avatar)

      const info = document.createElement('div')
      info.style.flex = '1'

      const name = document.createElement('div')
      name.textContent = peer.name || '未知节点'
      name.style.fontWeight = '600'
      name.style.fontSize = '14px'
      info.appendChild(name)

      const address = document.createElement('div')
      address.textContent = `${peer.ip}:${peer.port}`
      address.style.fontSize = '12px'
      address.style.color = 'rgba(255,255,255,0.6)'
      info.appendChild(address)

      item.appendChild(info)

      const connectBtn = document.createElement('button')
      connectBtn.textContent = '连接'
      connectBtn.style.padding = '6px 12px'
      connectBtn.style.background = '#5c7cfa'
      connectBtn.style.border = 'none'
      connectBtn.style.color = '#fff'
      connectBtn.style.borderRadius = '6px'
      connectBtn.style.cursor = 'pointer'
      connectBtn.addEventListener('click', async () => {
        const result = await window.petAPI.lanChatCreateSession(peer.id, peer.name)
        if (result.success) {
          refreshSessions()
          openChatSession(result.session.id)
        }
      })
      item.appendChild(connectBtn)

      peersContent.appendChild(item)
    })
  }

  // 打开聊天会话
  function openChatSession(sessionId) {
    _currentChatSessionId = sessionId
    // TODO: 实现聊天消息界面
    alert('聊天消息界面开发中...')
  }

  // 创建图标按钮
  function createIconButton(text, onClick) {
    const btn = document.createElement('button')
    btn.textContent = text
    btn.style.width = '28px'
    btn.style.height = '28px'
    btn.style.border = 'none'
    btn.style.background = 'rgba(255,255,255,0.1)'
    btn.style.color = '#fff'
    btn.style.borderRadius = '4px'
    btn.style.cursor = 'pointer'
    btn.style.fontSize = '16px'
    btn.style.display = 'flex'
    btn.style.alignItems = 'center'
    btn.style.justifyContent = 'center'
    btn.addEventListener('click', onClick)
    return btn
  }

  // 监听来自主进程的显示局域网聊天事件
  if (window.petAPI) {
    window.petAPI.onLanChatPeerDiscovered &&
      window.petAPI.onLanChatPeerDiscovered(data => {
        console.log('[LanChat] 发现节点:', data.peerInfo)
        refreshPeers()
      })

    window.petAPI.onLanChatPeerLost &&
      window.petAPI.onLanChatPeerLost(data => {
        console.log('[LanChat] 节点离线:', data.peerId)
        refreshPeers()
      })

    window.petAPI.onLanChatMessageSent &&
      window.petAPI.onLanChatMessageSent(message => {
        console.log('[LanChat] 消息已发送:', message)
        refreshSessions()
      })

    window.petAPI.onLanChatMessageReceived &&
      window.petAPI.onLanChatMessageReceived(message => {
        console.log('[LanChat] 收到消息:', message)
        refreshSessions()
        // TODO: 显示新消息通知
      })

    window.petAPI.onLanChatSessionCreated &&
      window.petAPI.onLanChatSessionCreated(session => {
        console.log('[LanChat] 会话已创建:', session)
        refreshSessions()
      })

    window.petAPI.onLanChatSessionClosed &&
      window.petAPI.onLanChatSessionClosed(data => {
        console.log('[LanChat] 会话已关闭:', data.sessionId)
        refreshSessions()
      })

    window.petAPI.onShowLanChat &&
      window.petAPI.onShowLanChat(data => {
        openLanChatPanel()
        if (data.sessionId) {
          openChatSession(data.sessionId)
        }
      })
  }

  // 定时刷新状态
  setInterval(() => {
    if (isRunning && lanChatPanel.style.display === 'flex') {
      refreshStatus()
    }
  }, 5000)

  // 导出打开面板函数
  window.openLanChatPanel = openLanChatPanel
})()
