/**
 * 区块链配置管理模块
 * 提供区块生成速度等关键信息的配置
 */

const fs = require('fs').promises
const path = require('path')
const os = require('os')

/**
 * 默认配置
 */
const DEFAULT_CONFIG = {
  // 区块链配置
  blockchain: {
    difficulty: 2, // 挖矿难度（前导零个数）
    miningInterval: 1000, // 挖矿间隔（毫秒）
    maxBlockSize: 100, // 每个区块最大交易数
    autoMine: true, // 是否自动挖矿
  },

  // 网络配置
  network: {
    port: 30123, // TCP服务端口
    broadcastPort: 30124, // UDP广播端口
    discoveryInterval: 5000, // 节点发现间隔（毫秒）
    heartbeatInterval: 30000, // 心跳间隔（毫秒）
    maxPeers: 50, // 最大节点数
    connectionTimeout: 10000, // 连接超时（毫秒）
  },

  // 聊天配置
  chat: {
    maxMessageSize: 10000, // 最大消息大小（字节）
    messageTimeout: 30000, // 消息超时（毫秒）
    autoReply: false, // 是否自动回复
    saveHistory: true, // 是否保存历史记录
    maxHistoryDays: 30, // 历史记录保留天数
  },

  // 存储配置
  storage: {
    basePath: path.join(os.homedir(), '.floating'),
    autoSave: true, // 是否自动保存
    saveInterval: 30000, // 保存间隔（毫秒）
    compression: false, // 是否启用压缩
  },

  // 性能配置
  performance: {
    maxPendingTransactions: 100, // 最大待处理交易数
    maxSyncThreads: 4, // 最大同步线程数
    cacheSize: 1000, // 缓存大小
  },

  // 安全配置
  security: {
    enableEncryption: false, // 是否启用加密
    maxConnectionsPerIP: 5, // 每个IP最大连接数
    banThreshold: 10, // 封禁阈值
  },
}

/**
 * 配置管理器类
 */
class ChainConfig {
  constructor(options = {}) {
    this.configPath =
      options.configPath || path.join(os.homedir(), '.floating', 'chain-config.json')
    this.config = null

    this.init()
  }

  /**
   * 初始化配置
   */
  async init() {
    // 确保目录存在
    const dir = path.dirname(this.configPath)
    await fs.mkdir(dir, { recursive: true })

    // 尝试加载配置
    await this.load()
  }

  /**
   * 加载配置
   */
  async load() {
    try {
      const data = await fs.readFile(this.configPath, 'utf-8')
      const loadedConfig = JSON.parse(data)

      // 合并配置，确保所有字段都存在
      this.config = this.mergeDeep(DEFAULT_CONFIG, loadedConfig)

      console.log('[ChainConfig] 配置已加载')
      return this.config
    } catch (err) {
      if (err.code === 'ENOENT') {
        console.log('[ChainConfig] 配置文件不存在，使用默认配置')
        this.config = JSON.parse(JSON.stringify(DEFAULT_CONFIG))
        await this.save()
        return this.config
      }
      console.error('[ChainConfig] 加载配置失败:', err)
      this.config = JSON.parse(JSON.stringify(DEFAULT_CONFIG))
      return this.config
    }
  }

  /**
   * 保存配置
   */
  async save() {
    if (!this.config) return

    try {
      const data = JSON.stringify(this.config, null, 2)
      await fs.writeFile(this.configPath, data, 'utf-8')
      console.log('[ChainConfig] 配置已保存')
      return true
    } catch (err) {
      console.error('[ChainConfig] 保存配置失败:', err)
      return false
    }
  }

  /**
   * 获取配置
   */
  get(path) {
    if (!this.config) {
      this.config = JSON.parse(JSON.stringify(DEFAULT_CONFIG))
    }

    // 支持点号路径访问，如 'blockchain.difficulty'
    const keys = path.split('.')
    let value = this.config

    for (const key of keys) {
      if (value && typeof value === 'object' && key in value) {
        value = value[key]
      } else {
        return undefined
      }
    }

    return value
  }

  /**
   * 设置配置
   */
  async set(path, value) {
    if (!this.config) {
      this.config = JSON.parse(JSON.stringify(DEFAULT_CONFIG))
    }

    const keys = path.split('.')
    let obj = this.config

    // 遍历到倒数第二层
    for (let i = 0; i < keys.length - 1; i++) {
      const key = keys[i]
      if (!(key in obj) || typeof obj[key] !== 'object') {
        obj[key] = {}
      }
      obj = obj[key]
    }

    // 设置最后一层的值
    obj[keys[keys.length - 1]] = value

    return await this.save()
  }

  /**
   * 重置为默认配置
   */
  async reset() {
    this.config = JSON.parse(JSON.stringify(DEFAULT_CONFIG))
    return await this.save()
  }

  /**
   * 获取所有配置
   */
  getAll() {
    if (!this.config) {
      this.config = JSON.parse(JSON.stringify(DEFAULT_CONFIG))
    }
    return JSON.parse(JSON.stringify(this.config))
  }

  /**
   * 导出配置
   */
  export() {
    return JSON.stringify(this.config, null, 2)
  }

  /**
   * 导入配置
   */
  async import(configString) {
    try {
      const importedConfig = JSON.parse(configString)
      this.config = this.mergeDeep(DEFAULT_CONFIG, importedConfig)
      return await this.save()
    } catch (err) {
      console.error('[ChainConfig] 导入配置失败:', err)
      return false
    }
  }

  /**
   * 获取区块链配置
   */
  getBlockchainConfig() {
    return this.get('blockchain')
  }

  /**
   * 获取网络配置
   */
  getNetworkConfig() {
    return this.get('network')
  }

  /**
   * 获取聊天配置
   */
  getChatConfig() {
    return this.get('chat')
  }

  /**
   * 获取存储配置
   */
  getStorageConfig() {
    return this.get('storage')
  }

  /**
   * 获取性能配置
   */
  getPerformanceConfig() {
    return this.get('performance')
  }

  /**
   * 获取安全配置
   */
  getSecurityConfig() {
    return this.get('security')
  }

  /**
   * 更新区块链配置
   */
  async updateBlockchainConfig(updates) {
    const current = this.getBlockchainConfig()
    const updated = { ...current, ...updates }
    return await this.set('blockchain', updated)
  }

  /**
   * 更新网络配置
   */
  async updateNetworkConfig(updates) {
    const current = this.getNetworkConfig()
    const updated = { ...current, ...updates }
    return await this.set('network', updated)
  }

  /**
   * 更新聊天配置
   */
  async updateChatConfig(updates) {
    const current = this.getChatConfig()
    const updated = { ...current, ...updates }
    return await this.set('chat', updated)
  }

  /**
   * 获取配置统计
   */
  getStats() {
    return {
      configPath: this.configPath,
      blockchainDifficulty: this.get('blockchain.difficulty'),
      miningInterval: this.get('blockchain.miningInterval'),
      networkPort: this.get('network.port'),
      discoveryInterval: this.get('network.discoveryInterval'),
      autoMine: this.get('blockchain.autoMine'),
      saveHistory: this.get('chat.saveHistory'),
    }
  }

  /**
   * 深度合并对象
   */
  mergeDeep(target, source) {
    const output = { ...target }

    for (const key of Object.keys(source)) {
      if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
        output[key] = this.mergeDeep(target[key] || {}, source[key])
      } else {
        output[key] = source[key]
      }
    }

    return output
  }

  /**
   * 验证配置
   */
  validate() {
    const errors = []

    // 验证区块难度
    if (this.config.blockchain.difficulty < 0 || this.config.blockchain.difficulty > 6) {
      errors.push('区块难度必须在 0-6 之间')
    }

    // 验证端口
    if (this.config.network.port < 1024 || this.config.network.port > 65535) {
      errors.push('网络端口必须在 1024-65535 之间')
    }

    if (this.config.network.broadcastPort < 1024 || this.config.network.broadcastPort > 65535) {
      errors.push('广播端口必须在 1024-65535 之间')
    }

    // 验证间隔
    if (this.config.network.discoveryInterval < 1000) {
      errors.push('发现间隔必须至少 1000ms')
    }

    return {
      valid: errors.length === 0,
      errors,
    }
  }
}

module.exports = { ChainConfig, DEFAULT_CONFIG }
