/**
 * 区块链存储模块
 * 负责区块和消息的本地持久化
 */

const fs = require('fs').promises
const path = require('path')
const os = require('os')

/**
 * 存储路径配置
 */
const STORAGE_PATHS = {
  BLOCKCHAIN: path.join(os.homedir(), '.floating', 'blockchain'),
  CHATS: path.join(os.homedir(), '.floating', 'chats'),
  NODES: path.join(os.homedir(), '.floating', 'nodes'),
}

/**
 * 区块链存储类
 */
class ChainStorage {
  constructor(options = {}) {
    this.basePath = options.basePath || STORAGE_PATHS.BLOCKCHAIN
    this.chainFilePath = path.join(this.basePath, 'chain.json')
    this.messagesFilePath = path.join(this.basePath, 'messages.json')
    this.blocksDir = path.join(this.basePath, 'blocks')

    this.blockCache = new Map() // uuid -> block
    this.messageCache = []

    this.init()
  }

  /**
   * 初始化存储目录
   */
  async init() {
    try {
      // 创建所有必需的目录
      await fs.mkdir(this.basePath, { recursive: true })
      await fs.mkdir(this.blocksDir, { recursive: true })
    } catch (err) {
      console.error('[ChainStorage] 初始化失败:', err)
    }
  }

  /**
   * 保存区块链
   */
  async saveBlockchain(blockchain) {
    try {
      const data = {
        chain: blockchain.chain,
        nodeId: blockchain.nodeId,
        difficulty: blockchain.difficulty,
        lastSaved: Date.now(),
      }

      await fs.writeFile(this.chainFilePath, JSON.stringify(data, null, 2), 'utf-8')
      console.log('[ChainStorage] 区块链已保存')
      return true
    } catch (err) {
      console.error('[ChainStorage] 保存区块链失败:', err)
      return false
    }
  }

  /**
   * 加载区块链
   */
  async loadBlockchain() {
    try {
      const data = await fs.readFile(this.chainFilePath, 'utf-8')
      const parsed = JSON.parse(data)

      // 缓存区块
      for (const block of parsed.chain) {
        this.blockCache.set(block.uuid, block)
      }

      console.log(`[ChainStorage] 已加载 ${parsed.chain.length} 个区块`)
      return parsed
    } catch (err) {
      if (err.code === 'ENOENT') {
        console.log('[ChainStorage] 区块链文件不存在，将创建新链')
        return null
      }
      console.error('[ChainStorage] 加载区块链失败:', err)
      return null
    }
  }

  /**
   * 保存单个区块
   */
  async saveBlock(block) {
    try {
      const blockFilePath = path.join(this.blocksDir, `${block.uuid}.json`)
      const data = JSON.stringify(block, null, 2)
      await fs.writeFile(blockFilePath, data, 'utf-8')

      // 更新缓存
      this.blockCache.set(block.uuid, block)

      console.log(`[ChainStorage] 区块已保存: ${block.uuid}`)
      return true
    } catch (err) {
      console.error('[ChainStorage] 保存区块失败:', err)
      return false
    }
  }

  /**
   * 加载单个区块
   */
  async loadBlock(uuid) {
    // 先从缓存获取
    if (this.blockCache.has(uuid)) {
      return this.blockCache.get(uuid)
    }

    try {
      const blockFilePath = path.join(this.blocksDir, `${uuid}.json`)
      const data = await fs.readFile(blockFilePath, 'utf-8')
      const block = JSON.parse(data)

      // 更新缓存
      this.blockCache.set(uuid, block)

      return block
    } catch (err) {
      if (err.code === 'ENOENT') {
        console.log(`[ChainStorage] 区块不存在: ${uuid}`)
        return null
      }
      console.error('[ChainStorage] 加载区块失败:', err)
      return null
    }
  }

  /**
   * 保存消息
   */
  async saveMessage(message) {
    try {
      this.messageCache.push(message)

      // 定期批量保存（这里简化处理，每次保存）
      const data = JSON.stringify(this.messageCache, null, 2)
      await fs.writeFile(this.messagesFilePath, data, 'utf-8')

      return true
    } catch (err) {
      console.error('[ChainStorage] 保存消息失败:', err)
      return false
    }
  }

  /**
   * 加载所有消息
   */
  async loadMessages() {
    try {
      const data = await fs.readFile(this.messagesFilePath, 'utf-8')
      this.messageCache = JSON.parse(data)
      console.log(`[ChainStorage] 已加载 ${this.messageCache.length} 条消息`)
      return this.messageCache
    } catch (err) {
      if (err.code === 'ENOENT') {
        console.log('[ChainStorage] 消息文件不存在')
        this.messageCache = []
        return []
      }
      console.error('[ChainStorage] 加载消息失败:', err)
      return []
    }
  }

  /**
   * 根据UUID获取区块
   */
  async getBlockByUUID(uuid) {
    return this.loadBlock(uuid)
  }

  /**
   * 根据消息UUID获取关联的区块
   */
  async getBlockByMessageUUID(messageUUID) {
    // 遍历所有区块，查找包含该消息的区块
    for (const block of this.blockCache.values()) {
      if (block.data && block.data.transactions) {
        const found = block.data.transactions.find(tx => tx.id === messageUUID)
        if (found) {
          return block
        }
      }
    }

    // 如果缓存中没有，尝试从磁盘加载
    try {
      const files = await fs.readdir(this.blocksDir)
      for (const file of files) {
        if (file.endsWith('.json')) {
          const loadedUUID = file.replace('.json', '')
          if (!this.blockCache.has(loadedUUID)) {
            const block = await this.loadBlock(loadedUUID)
            if (block && block.data && block.data.transactions) {
              const found = block.data.transactions.find(tx => tx.id === messageUUID)
              if (found) {
                return block
              }
            }
          }
        }
      }
    } catch (err) {
      console.error('[ChainStorage] 查找区块失败:', err)
    }

    return null
  }

  /**
   * 获取存储统计信息
   */
  async getStats() {
    try {
      const files = await fs.readdir(this.blocksDir)
      const totalSize = await this.getDirectorySize(this.blocksDir)

      return {
        blockCount: this.blockCache.size,
        messageCount: this.messageCache.length,
        diskBlockCount: files.length,
        totalSize: totalSize,
        basePath: this.basePath,
      }
    } catch (err) {
      console.error('[ChainStorage] 获取统计信息失败:', err)
      return {
        blockCount: 0,
        messageCount: 0,
        diskBlockCount: 0,
        totalSize: 0,
        basePath: this.basePath,
      }
    }
  }

  /**
   * 获取目录大小
   */
  async getDirectorySize(dirPath) {
    let totalSize = 0

    try {
      const files = await fs.readdir(dirPath)
      for (const file of files) {
        const filePath = path.join(dirPath, file)
        const stats = await fs.stat(filePath)
        if (stats.isDirectory()) {
          totalSize += await this.getDirectorySize(filePath)
        } else {
          totalSize += stats.size
        }
      }
    } catch (_err) {
      // 忽略错误
    }

    return totalSize
  }

  /**
   * 清空存储
   */
  async clear() {
    try {
      // 清空缓存
      this.blockCache.clear()
      this.messageCache = []

      // 删除文件
      await fs.unlink(this.chainFilePath).catch(() => {})
      await fs.unlink(this.messagesFilePath).catch(() => {})

      // 删除区块文件
      const files = await fs.readdir(this.blocksDir)
      for (const file of files) {
        if (file.endsWith('.json')) {
          await fs.unlink(path.join(this.blocksDir, file)).catch(() => {})
        }
      }

      console.log('[ChainStorage] 存储已清空')
      return true
    } catch (err) {
      console.error('[ChainStorage] 清空存储失败:', err)
      return false
    }
  }

  /**
   * 备份存储
   */
  async backup(backupPath) {
    try {
      const timestamp = Date.now()
      const backupDir = path.join(backupPath, `floating-backup-${timestamp}`)
      await fs.mkdir(backupDir, { recursive: true })

      // 复制文件
      await fs.copyFile(this.chainFilePath, path.join(backupDir, 'chain.json')).catch(() => {})
      await fs
        .copyFile(this.messagesFilePath, path.join(backupDir, 'messages.json'))
        .catch(() => {})

      // 复制区块目录
      await this.copyDirectory(this.blocksDir, path.join(backupDir, 'blocks'))

      console.log(`[ChainStorage] 备份完成: ${backupDir}`)
      return backupDir
    } catch (err) {
      console.error('[ChainStorage] 备份失败:', err)
      return null
    }
  }

  /**
   * 复制目录
   */
  async copyDirectory(src, dest) {
    await fs.mkdir(dest, { recursive: true })
    const entries = await fs.readdir(src, { withFileTypes: true })

    for (const entry of entries) {
      const srcPath = path.join(src, entry.name)
      const destPath = path.join(dest, entry.name)

      if (entry.isDirectory()) {
        await this.copyDirectory(srcPath, destPath)
      } else {
        await fs.copyFile(srcPath, destPath)
      }
    }
  }
}

module.exports = { ChainStorage, STORAGE_PATHS }
