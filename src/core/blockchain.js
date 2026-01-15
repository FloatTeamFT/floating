/**
 * 区块链核心模块
 * 负责区块的生成、验证和链式结构维护
 */

const crypto = require('crypto')

/**
 * 生成 UUID v4
 */
function uuidv4() {
  return crypto.randomUUID()
}

/**
 * 区块类
 */
class Block {
  constructor(index, timestamp, data, previousHash = '', uuid) {
    this.index = index // 区块索引
    this.timestamp = timestamp // 时间戳
    this.data = data // 区块数据（聊天消息）
    this.previousHash = previousHash // 前一个区块的哈希
    this.nonce = 0 // 随机数（用于挖矿）
    this.uuid = uuid || uuidv4() // 全局唯一标识
    this.hash = '' // 当前区块的哈希
  }

  /**
   * 计算区块哈希
   */
  calculateHash() {
    const data =
      this.index +
      this.previousHash +
      this.timestamp +
      JSON.stringify(this.data) +
      this.nonce +
      this.uuid
    return this.sha256(data)
  }

  /**
   * SHA256哈希计算
   */
  sha256(data) {
    return require('crypto').createHash('sha256').update(data).digest('hex')
  }

  /**
   * 挖矿（工作量证明）
   * @param {string} difficulty - 难度值（前导零的个数）
   */
  mineBlock(difficulty) {
    const target = Array(difficulty + 1).join('0')
    while (this.hash.substring(0, difficulty) !== target) {
      this.nonce++
      this.hash = this.calculateHash()
    }
  }
}

/**
 * 区块链类
 */
class Blockchain {
  constructor(config = {}) {
    this.chain = []
    this.difficulty = config.difficulty || 2 // 挖矿难度
    this.miningInterval = config.miningInterval || 1000 // 生成间隔(ms)
    this.pendingTransactions = [] // 待处理交易
    this.nodeId = config.nodeId || `node-${uuidv4().substring(0, 8)}`
  }

  /**
   * 获取最新区块
   */
  getLatestBlock() {
    return this.chain[this.chain.length - 1]
  }

  /**
   * 添加新区块
   */
  addBlock(block) {
    block.previousHash = this.getLatestBlock().hash
    block.mineBlock(this.difficulty)
    this.chain.push(block)
    return block
  }

  /**
   * 创建创世区块
   */
  createGenesisBlock() {
    const genesisData = {
      message: '创世区块 - 浮灵局域网聊天系统启动',
      sender: 'system',
      timestamp: Date.now(),
    }
    const genesisBlock = new Block(0, Date.now(), genesisData, '0', uuidv4())
    genesisBlock.hash = genesisBlock.calculateHash()
    this.chain.push(genesisBlock)
    return genesisBlock
  }

  /**
   * 添加聊天消息到区块链
   */
  addMessage(message) {
    const transaction = {
      id: uuidv4(),
      sender: message.sender,
      receiver: message.receiver,
      content: message.content,
      timestamp: message.timestamp || Date.now(),
      type: message.type || 'chat', // chat, system, join, leave
    }
    this.pendingTransactions.push(transaction)
    return this.minePendingTransactions()
  }

  /**
   * 挖矿待处理交易
   */
  minePendingTransactions() {
    if (this.pendingTransactions.length === 0) {
      return null
    }

    const blockData = {
      transactions: [...this.pendingTransactions],
      miner: this.nodeId,
    }

    const previousHash = this.chain.length > 0 ? this.getLatestBlock().hash : '0'
    const newBlock = new Block(this.chain.length, Date.now(), blockData, previousHash, uuidv4())

    newBlock.mineBlock(this.difficulty)
    this.chain.push(newBlock)

    const minedBlock = {
      block: newBlock,
      transactions: [...this.pendingTransactions],
    }

    this.pendingTransactions = []
    return minedBlock
  }

  /**
   * 替换链（接收更长的链）
   */
  replaceChain(newChain) {
    if (newChain.length <= this.chain.length) {
      return false
    }
    if (!Blockchain.validateChain(newChain)) {
      return false
    }
    this.chain = newChain
    return true
  }

  /**
   * 根据UUID查询区块
   */
  getBlockByUUID(uuid) {
    return this.chain.find(block => block.uuid === uuid)
  }

  /**
   * 获取所有消息（按时间顺序）
   */
  getAllMessages() {
    const messages = []
    for (const block of this.chain) {
      if (block.data && block.data.transactions) {
        for (const tx of block.data.transactions) {
          messages.push(tx)
        }
      }
    }
    return messages.sort((a, b) => a.timestamp - b.timestamp)
  }

  /**
   * 获取与特定节点的聊天记录
   */
  getMessagesWithPeer(peerId) {
    const allMessages = this.getAllMessages()
    return allMessages.filter(
      msg =>
        (msg.sender === this.nodeId && msg.receiver === peerId) ||
        (msg.sender === peerId && msg.receiver === this.nodeId) ||
        msg.type === 'system' // 系统消息也包含
    )
  }

  /**
   * 获取区块链统计信息
   */
  getStats() {
    return {
      chainLength: this.chain.length,
      nodeId: this.nodeId,
      difficulty: this.difficulty,
      totalMessages: this.getAllMessages().length,
      pendingTransactions: this.pendingTransactions.length,
    }
  }

  /**
   * 序列化为JSON
   */
  toJSON() {
    return JSON.stringify({
      chain: this.chain,
      nodeId: this.nodeId,
      difficulty: this.difficulty,
    })
  }

  /**
   * 从JSON反序列化
   */
  static fromJSON(jsonString) {
    const data = JSON.parse(jsonString)
    const blockchain = new Blockchain({ nodeId: data.nodeId, difficulty: data.difficulty })
    blockchain.chain = data.chain.map(b => {
      const block = new Block(b.index, b.timestamp, b.data, b.previousHash, b.uuid)
      block.hash = b.hash
      block.nonce = b.nonce
      return block
    })
    return blockchain
  }

  /**
   * 验证外部链（静态方法）
   */
  static validateChain(chain) {
    for (let i = 1; i < chain.length; i++) {
      const currentBlock = chain[i]
      const previousBlock = chain[i - 1]

      const block = new Block(
        currentBlock.index,
        currentBlock.timestamp,
        currentBlock.data,
        currentBlock.previousHash,
        currentBlock.uuid
      )
      block.hash = currentBlock.hash
      block.nonce = currentBlock.nonce

      if (currentBlock.hash !== block.calculateHash()) {
        return false
      }

      if (currentBlock.previousHash !== previousBlock.hash) {
        return false
      }
    }
    return true
  }

  /**
   * 同步区块（添加缺失的区块）
   */
  syncBlocks(receivedBlock) {
    // 检查是否已存在该区块
    const exists = this.chain.find(b => b.uuid === receivedBlock.uuid)
    if (exists) return false

    // 添加到链末尾
    if (this.getLatestBlock().hash === receivedBlock.previousHash) {
      const block = new Block(
        receivedBlock.index,
        receivedBlock.timestamp,
        receivedBlock.data,
        receivedBlock.previousHash,
        receivedBlock.uuid
      )
      block.hash = receivedBlock.hash
      block.nonce = receivedBlock.nonce
      this.chain.push(block)
      return true
    }
    return false
  }
}

module.exports = { Blockchain, Block }
