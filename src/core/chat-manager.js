/**
 * 聊天消息管理模块
 * 负责聊天会话管理和消息路由
 */

const crypto = require('crypto')

/**
 * 生成 UUID v4
 */
function uuidv4() {
  return crypto.randomUUID()
}

/**
 * 聊天会话类
 */
class ChatSession {
  constructor(peerId, peerName) {
    this.id = uuidv4()
    this.peerId = peerId
    this.peerName = peerName
    this.messages = []
    this.createdAt = Date.now()
    this.lastActiveAt = Date.now()
  }

  /**
   * 添加消息
   */
  addMessage(message) {
    this.messages.push(message)
    this.lastActiveAt = Date.now()
  }

  /**
   * 获取所有消息
   */
  getMessages() {
    return this.messages
  }

  /**
   * 获取最新消息
   */
  getLastMessage() {
    return this.messages[this.messages.length - 1] || null
  }

  /**
   * 清空消息
   */
  clear() {
    this.messages = []
    this.lastActiveAt = Date.now()
  }
}

/**
 * 聊天管理器类
 */
class ChatManager {
  constructor(config = {}) {
    this.nodeId = config.nodeId || `node-${uuidv4().substring(0, 8)}`
    this.nodeName = config.nodeName || '浮灵'
    this.blockchain = config.blockchain
    this.network = config.network
    this.storage = config.storage

    this.sessions = new Map() // sessionId -> ChatSession
    this.activeSessionId = null

    this.onMessageSent = null
    this.onMessageReceived = null
    this.onSessionCreated = null
    this.onSessionClosed = null
  }

  /**
   * 创建新的聊天会话
   */
  createSession(peerId, peerName) {
    const session = new ChatSession(peerId, peerName)
    this.sessions.set(session.id, session)
    this.activeSessionId = session.id

    // 记录到区块链
    if (this.blockchain) {
      this.blockchain.addMessage({
        sender: this.nodeId,
        receiver: peerId,
        content: `与 ${peerName} 建立连接`,
        type: 'join',
        timestamp: Date.now(),
      })
    }

    if (this.onSessionCreated) {
      this.onSessionCreated(session)
    }

    return session
  }

  /**
   * 获取会话
   */
  getSession(sessionId) {
    return this.sessions.get(sessionId)
  }

  /**
   * 获取与指定节点的会话
   */
  getSessionByPeerId(peerId) {
    for (const [_sessionId, session] of this.sessions.entries()) {
      if (session.peerId === peerId) {
        return session
      }
    }
    return null
  }

  /**
   * 关闭会话
   */
  closeSession(sessionId) {
    const session = this.sessions.get(sessionId)
    if (!session) return false

    // 记录到区块链
    if (this.blockchain) {
      this.blockchain.addMessage({
        sender: this.nodeId,
        receiver: session.peerId,
        content: `与 ${session.peerName} 断开连接`,
        type: 'leave',
        timestamp: Date.now(),
      })
    }

    this.sessions.delete(sessionId)
    if (this.activeSessionId === sessionId) {
      this.activeSessionId = null
    }

    if (this.onSessionClosed) {
      this.onSessionClosed(sessionId)
    }

    return true
  }

  /**
   * 发送消息
   */
  async sendMessage(receiverId, content) {
    const message = {
      id: uuidv4(),
      senderId: this.nodeId,
      senderName: this.nodeName,
      receiverId,
      content,
      timestamp: Date.now(),
      status: 'pending',
    }

    // 添加到会话
    const session = this.getSessionByPeerId(receiverId)
    if (session) {
      session.addMessage(message)
    }

    // 记录到区块链
    if (this.blockchain) {
      const result = this.blockchain.addMessage({
        sender: this.nodeId,
        receiver: receiverId,
        content,
        type: 'chat',
        timestamp: Date.now(),
      })

      // 关联区块UUID
      if (result && result.block) {
        message.blockUUID = result.block.uuid
      }
    }

    // 通过网络发送
    if (this.network) {
      this.network.sendChatMessage(receiverId, content, err => {
        if (err) {
          message.status = 'failed'
          console.error('[ChatManager] 发送失败:', err)
        } else {
          message.status = 'sent'
          if (this.onMessageSent) {
            this.onMessageSent(message)
          }
        }

        // 持久化
        if (this.storage) {
          this.storage.saveMessage(message)
        }
      })
    } else {
      message.status = 'sent'
      if (this.onMessageSent) {
        this.onMessageSent(message)
      }

      if (this.storage) {
        this.storage.saveMessage(message)
      }
    }

    return message
  }

  /**
   * 接收消息
   */
  receiveMessage(message) {
    const chatMessage = {
      id: message.id || uuidv4(),
      senderId: message.senderId,
      senderName: message.senderName || '未知',
      receiverId: this.nodeId,
      content: message.content,
      timestamp: message.timestamp || Date.now(),
      status: 'received',
    }

    // 添加到会话
    let session = this.getSessionByPeerId(chatMessage.senderId)
    if (!session) {
      session = this.createSession(chatMessage.senderId, chatMessage.senderName)
    } else {
      session.addMessage(chatMessage)
    }

    // 记录到区块链
    if (this.blockchain) {
      const result = this.blockchain.addMessage({
        sender: chatMessage.senderId,
        receiver: this.nodeId,
        content: chatMessage.content,
        type: 'chat',
        timestamp: chatMessage.timestamp,
      })

      // 关联区块UUID
      if (result && result.block) {
        chatMessage.blockUUID = result.block.uuid
      }
    }

    // 持久化
    if (this.storage) {
      this.storage.saveMessage(chatMessage)
    }

    if (this.onMessageReceived) {
      this.onMessageReceived(chatMessage)
    }

    return chatMessage
  }

  /**
   * 获取活跃会话
   */
  getActiveSession() {
    if (!this.activeSessionId) return null
    return this.sessions.get(this.activeSessionId)
  }

  /**
   * 设置活跃会话
   */
  setActiveSession(sessionId) {
    this.activeSessionId = sessionId
    const session = this.sessions.get(sessionId)
    if (session) {
      session.lastActiveAt = Date.now()
    }
  }

  /**
   * 获取所有会话
   */
  getAllSessions() {
    return Array.from(this.sessions.values()).sort((a, b) => b.lastActiveAt - a.lastActiveAt)
  }

  /**
   * 从区块链加载消息
   */
  loadMessagesFromBlockchain() {
    if (!this.blockchain) return

    const allMessages = this.blockchain.getAllMessages()

    for (const msg of allMessages) {
      // 确保消息是我们发送的或接收的
      if (msg.sender === this.nodeId || msg.receiver === this.nodeId) {
        const peerId = msg.sender === this.nodeId ? msg.receiver : msg.sender
        let session = this.getSessionByPeerId(peerId)

        if (!session && msg.type !== 'system') {
          session = this.createSession(peerId, `节点-${peerId.substring(0, 8)}`)
        }

        if (session) {
          const chatMessage = {
            id: msg.id,
            senderId: msg.sender,
            senderName:
              msg.sender === this.nodeId ? this.nodeName : `节点-${msg.sender.substring(0, 8)}`,
            receiverId: msg.receiver,
            content: msg.content,
            timestamp: msg.timestamp,
            status: msg.sender === this.nodeId ? 'sent' : 'received',
            type: msg.type,
          }
          session.addMessage(chatMessage)
        }
      }
    }
  }

  /**
   * 获取会话统计
   */
  getSessionStats() {
    return {
      totalSessions: this.sessions.size,
      activeSessionId: this.activeSessionId,
      sessions: this.getAllSessions().map(s => ({
        id: s.id,
        peerId: s.peerId,
        peerName: s.peerName,
        messageCount: s.messages.length,
        createdAt: s.createdAt,
        lastActiveAt: s.lastActiveAt,
      })),
    }
  }

  /**
   * 清理过期会话
   */
  cleanupOldSessions(maxAge = 7 * 24 * 60 * 60 * 1000) {
    // 默认7天
    const now = Date.now()
    const expiredSessions = []

    for (const [id, session] of this.sessions.entries()) {
      if (now - session.lastActiveAt > maxAge) {
        expiredSessions.push(id)
      }
    }

    for (const id of expiredSessions) {
      this.closeSession(id)
    }

    return expiredSessions.length
  }

  /**
   * 导出会话数据
   */
  exportSessions() {
    return {
      nodeId: this.nodeId,
      sessions: Array.from(this.sessions.entries()).map(([id, session]) => ({
        id,
        peerId: session.peerId,
        peerName: session.peerName,
        messages: session.messages,
        createdAt: session.createdAt,
        lastActiveAt: session.lastActiveAt,
      })),
      activeSessionId: this.activeSessionId,
    }
  }

  /**
   * 导入会话数据
   */
  importSessions(data) {
    for (const sessionData of data.sessions) {
      const session = new ChatSession(sessionData.peerId, sessionData.peerName)
      session.id = sessionData.id
      session.messages = sessionData.messages || []
      session.createdAt = sessionData.createdAt
      session.lastActiveAt = sessionData.lastActiveAt
      this.sessions.set(session.id, session)
    }
    this.activeSessionId = data.activeSessionId
  }
}

module.exports = { ChatManager, ChatSession }
