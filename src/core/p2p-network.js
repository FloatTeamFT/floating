/**
 * P2P网络服务模块
 * 负责节点发现、连接管理和消息广播
 */

const dgram = require('dgram')
const os = require('os')

/**
 * P2P网络服务类
 */
class P2PNetworkService {
  constructor(config = {}) {
    this.nodeId = config.nodeId
    this.port = config.port || 30123
    this.broadcastPort = config.broadcastPort || 30124
    this.discoveryInterval = config.discoveryInterval || 5000 // 节点发现间隔

    this.server = null
    this.broadcastSocket = null
    this.peers = new Map() // peerId -> { id, ip, port, lastSeen, name }

    this.onPeerDiscovered = null
    this.onPeerLost = null
    this.onMessageReceived = null
    this.onBlockReceived = null

    this.discoveryTimer = null
    this.isRunning = false
  }

  /**
   * 启动网络服务
   */
  async start() {
    if (this.isRunning) return

    // 启动TCP服务器
    await this.startTCPServer()

    // 启动UDP广播服务
    await this.startBroadcastService()

    // 开始节点发现
    this.startDiscovery()

    this.isRunning = true
    console.log(`[P2P] 网络服务已启动，节点ID: ${this.nodeId}`)
  }

  /**
   * 停止网络服务
   */
  async stop() {
    if (this.discoveryTimer) {
      clearInterval(this.discoveryTimer)
      this.discoveryTimer = null
    }

    // 广播离开消息
    this.broadcast('LEAVE', { nodeId: this.nodeId })

    if (this.server) {
      this.server.close()
      this.server = null
    }

    if (this.broadcastSocket) {
      this.broadcastSocket.close()
      this.broadcastSocket = null
    }

    this.peers.clear()
    this.isRunning = false
    console.log('[P2P] 网络服务已停止')
  }

  /**
   * 启动TCP服务器
   */
  startTCPServer() {
    return new Promise(resolve => {
      const net = require('net')
      this.server = net.createServer(socket => {
        this.handleTCPConnection(socket)
      })

      this.server.on('error', err => {
        console.error('[P2P] TCP服务器错误:', err)
      })

      this.server.listen(this.port, '0.0.0.0', () => {
        console.log(`[P2P] TCP服务器监听端口 ${this.port}`)
        resolve()
      })
    })
  }

  /**
   * 处理TCP连接
   */
  handleTCPConnection(socket) {
    const peerId = socket.remoteAddress + ':' + socket.remotePort
    console.log(`[P2P] 新连接: ${peerId}`)

    let buffer = ''

    socket.on('data', data => {
      buffer += data.toString()

      // 尝试解析完整的JSON消息
      while (buffer.includes('\n')) {
        const newlineIndex = buffer.indexOf('\n')
        const messageStr = buffer.substring(0, newlineIndex)
        buffer = buffer.substring(newlineIndex + 1)

        try {
          const message = JSON.parse(messageStr)
          this.handleTCPMessage(message, socket)
        } catch (e) {
          console.error('[P2P] 消息解析错误:', e)
        }
      }
    })

    socket.on('close', () => {
      console.log(`[P2P] 连接关闭: ${peerId}`)
    })

    socket.on('error', err => {
      console.error(`[P2P] 连接错误 ${peerId}:`, err)
    })
  }

  /**
   * 处理TCP消息
   */
  handleTCPMessage(message, socket) {
    switch (message.type) {
      case 'CHAT':
        this.handleChatMessage(message)
        break
      case 'BLOCK':
        this.handleBlockMessage(message)
        break
      case 'SYNC_CHAIN':
        this.handleSyncChainRequest(message, socket)
        break
      case 'PEER_INFO':
        this.handlePeerInfo(message)
        break
      case 'PING':
        this.sendTCPMessage(socket, { type: 'PONG', nodeId: this.nodeId })
        break
      default:
        console.log('[P2P] 未知消息类型:', message.type)
    }
  }

  /**
   * 处理聊天消息
   */
  handleChatMessage(message) {
    if (this.onMessageReceived) {
      this.onMessageReceived(message)
    }
  }

  /**
   * 处理区块消息
   */
  handleBlockMessage(message) {
    if (this.onBlockReceived) {
      this.onBlockReceived(message.block)
    }
  }

  /**
   * 处理链同步请求
   */
  handleSyncChainRequest(_message, _socket) {
    // 这里应该返回区块链数据
    // 由外部调用者处理
  }

  /**
   * 处理节点信息
   */
  handlePeerInfo(message) {
    const { nodeId, name, ip, port } = message
    this.addPeer(nodeId, { id: nodeId, name, ip, port, lastSeen: Date.now() })
  }

  /**
   * 启动广播服务（UDP）
   */
  startBroadcastService() {
    return new Promise(resolve => {
      this.broadcastSocket = dgram.createSocket('udp4')

      // 监听广播消息
      this.broadcastSocket.on('message', (msg, rinfo) => {
        this.handleBroadcastMessage(msg.toString(), rinfo)
      })

      this.broadcastSocket.on('error', err => {
        console.error('[P2P] 广播服务错误:', err)
      })

      this.broadcastSocket.bind(this.broadcastPort, '0.0.0.0', () => {
        console.log(`[P2P] 广播服务监听端口 ${this.broadcastPort}`)
        resolve()
      })
    })
  }

  /**
   * 处理广播消息
   */
  handleBroadcastMessage(messageStr, rinfo) {
    // 忽略自己的消息
    if (messageStr.includes(this.nodeId)) return

    try {
      const message = JSON.parse(messageStr)
      const senderIp = rinfo.address

      switch (message.type) {
        case 'DISCOVER':
          // 收到节点发现消息，回复自己的信息
          this.sendBroadcastReply(senderIp)
          // 添加发现的节点
          this.addPeer(message.nodeId, {
            id: message.nodeId,
            ip: senderIp,
            port: message.port,
            name: message.name || '未知节点',
            lastSeen: Date.now(),
          })
          break

        case 'DISCOVER_REPLY':
          // 添加发现的节点
          this.addPeer(message.nodeId, {
            id: message.nodeId,
            ip: senderIp,
            port: message.port,
            name: message.name || '未知节点',
            lastSeen: Date.now(),
          })
          break

        case 'LEAVE':
          // 节点离开
          if (this.onPeerLost) {
            this.onPeerLost(message.nodeId)
          }
          this.removePeer(message.nodeId)
          break
      }
    } catch (e) {
      console.error('[P2P] 广播消息解析错误:', e)
    }
  }

  /**
   * 发送广播回复
   */
  sendBroadcastReply(targetIp) {
    const message = {
      type: 'DISCOVER_REPLY',
      nodeId: this.nodeId,
      port: this.port,
      name: this.getNodeName(),
      timestamp: Date.now(),
    }

    const buffer = Buffer.from(JSON.stringify(message))
    this.broadcastSocket.send(buffer, this.broadcastPort, targetIp)
  }

  /**
   * 开始节点发现
   */
  startDiscovery() {
    // 立即发送一次发现消息
    this.broadcastDiscovery()

    // 定时发送发现消息
    this.discoveryTimer = setInterval(() => {
      this.broadcastDiscovery()
      this.checkPeerHeartbeat()
    }, this.discoveryInterval)
  }

  /**
   * 广播发现消息
   */
  broadcastDiscovery() {
    const message = {
      type: 'DISCOVER',
      nodeId: this.nodeId,
      port: this.port,
      name: this.getNodeName(),
      timestamp: Date.now(),
    }

    const buffer = Buffer.from(JSON.stringify(message))

    // 获取所有网络接口
    const interfaces = os.networkInterfaces()
    for (const ifaceName of Object.keys(interfaces)) {
      const iface = interfaces[ifaceName]
      for (const config of iface) {
        // 只广播到局域网地址
        if (config.family === 'IPv4' && !config.internal) {
          const parts = config.address.split('.')
          const broadcastAddress = `${parts[0]}.${parts[1]}.${parts[2]}.255`
          this.broadcastSocket.send(buffer, this.broadcastPort, broadcastAddress)
        }
      }
    }
  }

  /**
   * 广播消息
   */
  broadcast(type, data) {
    const message = {
      type,
      nodeId: this.nodeId,
      ...data,
      timestamp: Date.now(),
    }

    const buffer = Buffer.from(JSON.stringify(message))

    const interfaces = os.networkInterfaces()
    for (const ifaceName of Object.keys(interfaces)) {
      const iface = interfaces[ifaceName]
      for (const config of iface) {
        if (config.family === 'IPv4' && !config.internal) {
          const parts = config.address.split('.')
          const broadcastAddress = `${parts[0]}.${parts[1]}.${parts[2]}.255`
          this.broadcastSocket.send(buffer, this.broadcastPort, broadcastAddress)
        }
      }
    }
  }

  /**
   * 发送TCP消息
   */
  sendTCPMessage(socket, message) {
    return new Promise((resolve, reject) => {
      const messageStr = JSON.stringify(message) + '\n'
      socket.write(messageStr, err => {
        if (err) reject(err)
        else resolve()
      })
    })
  }

  /**
   * 连接到指定节点
   */
  connectToPeer(peerId, callback) {
    const peer = this.peers.get(peerId)
    if (!peer) {
      callback?.(new Error('节点不存在'))
      return
    }

    const net = require('net')
    const socket = net.createConnection(peer.port, peer.ip)

    socket.on('connect', () => {
      console.log(`[P2P] 已连接到节点: ${peerId}`)
      callback?.(null, socket)

      // 发送节点信息
      this.sendTCPMessage(socket, {
        type: 'PEER_INFO',
        nodeId: this.nodeId,
        name: this.getNodeName(),
        ip: socket.localAddress,
        port: this.port,
      })
    })

    socket.on('error', err => {
      console.error(`[P2P] 连接节点失败 ${peerId}:`, err)
      callback?.(err)
    })

    socket.on('data', data => {
      this.handleTCPData(data, socket)
    })

    return socket
  }

  /**
   * 处理TCP数据
   */
  handleTCPData(data, socket) {
    let messageStr = data.toString().trim()
    try {
      const message = JSON.parse(messageStr)
      this.handleTCPMessage(message, socket)
    } catch (e) {
      console.error('[P2P] 数据解析错误:', e)
    }
  }

  /**
   * 发送聊天消息
   */
  sendChatMessage(receiverId, content, callback) {
    const peer = this.peers.get(receiverId)
    if (!peer) {
      callback?.(new Error('目标节点不在线'))
      return
    }

    this.connectToPeer(receiverId, (err, socket) => {
      if (err) {
        callback?.(err)
        return
      }

      const message = {
        type: 'CHAT',
        senderId: this.nodeId,
        receiverId,
        content,
        timestamp: Date.now(),
      }

      this.sendTCPMessage(socket, message)
        .then(() => callback?.(null))
        .catch(err => callback?.(err))
    })
  }

  /**
   * 广播区块
   */
  broadcastBlock(block) {
    this.peers.forEach((peer, peerId) => {
      this.connectToPeer(peerId, (err, socket) => {
        if (err) return

        this.sendTCPMessage(socket, {
          type: 'BLOCK',
          block,
          senderId: this.nodeId,
        })
      })
    })
  }

  /**
   * 添加节点
   */
  addPeer(peerId, peerInfo) {
    if (peerId === this.nodeId) return // 不添加自己

    const isNew = !this.peers.has(peerId)
    this.peers.set(peerId, { ...peerInfo, lastSeen: Date.now() })

    if (isNew && this.onPeerDiscovered) {
      this.onPeerDiscovered(peerId, peerInfo)
    }
  }

  /**
   * 移除节点
   */
  removePeer(peerId) {
    this.peers.delete(peerId)
  }

  /**
   * 检查节点心跳
   */
  checkPeerHeartbeat() {
    const timeout = 30000 // 30秒无响应视为离线
    const now = Date.now()

    for (const [peerId, peer] of this.peers.entries()) {
      if (now - peer.lastSeen > timeout) {
        console.log(`[P2P] 节点离线: ${peerId}`)
        if (this.onPeerLost) {
          this.onPeerLost(peerId)
        }
        this.removePeer(peerId)
      }
    }
  }

  /**
   * 获取所有在线节点
   */
  getPeers() {
    return Array.from(this.peers.values()).map(peer => ({
      id: peer.id,
      name: peer.name,
      ip: peer.ip,
      port: peer.port,
      lastSeen: peer.lastSeen,
    }))
  }

  /**
   * 随机选择一个在线节点
   */
  getRandomPeer() {
    const peers = this.getPeers()
    if (peers.length === 0) return null
    return peers[Math.floor(Math.random() * peers.length)]
  }

  /**
   * 获取节点名称
   */
  getNodeName() {
    const hostname = os.hostname()
    return `浮灵-${hostname.substring(0, 8)}`
  }

  /**
   * 获取网络统计信息
   */
  getStats() {
    return {
      nodeId: this.nodeId,
      nodeName: this.getNodeName(),
      isRunning: this.isRunning,
      peerCount: this.peers.size,
      peers: this.getPeers(),
      port: this.port,
      broadcastPort: this.broadcastPort,
    }
  }
}

module.exports = { P2PNetworkService }
