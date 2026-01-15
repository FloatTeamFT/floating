/**
 * UUID生成工具模块
 * 提供多种UUID生成方案和工具函数
 */

const crypto = require('crypto')

/**
 * UUID生成器类
 */
class UUIDHelper {
  /**
   * 生成v4 UUID（随机）
   */
  static v4() {
    return crypto.randomUUID()
  }

  /**
   * 生成短UUID（用于显示）
   * @param {number} length - 短UUID长度
   */
  static short(length = 8) {
    const uuid = this.v4()
    return uuid.replace(/-/g, '').substring(0, length)
  }

  /**
   * 生成带前缀的UUID
   * @param {string} prefix - 前缀
   */
  static withPrefix(prefix = 'msg') {
    return `${prefix}-${this.short()}`
  }

  /**
   * 生成时间戳UUID（包含时间信息）
   */
  static timestamp() {
    const timestamp = Date.now().toString(36)
    const randomPart = crypto.randomBytes(8).toString('hex')
    return `${timestamp}-${randomPart}`
  }

  /**
   * 验证UUID格式
   */
  static isValid(uuid) {
    const regex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    return regex.test(uuid)
  }

  /**
   * 生成节点ID
   */
  static nodeId() {
    return `node-${this.v4().substring(0, 8)}`
  }

  /**
   * 生成会话ID
   */
  static sessionId() {
    return `session-${this.v4().substring(0, 12)}`
  }

  /**
   * 生成消息ID
   */
  static messageId() {
    return `msg-${this.v4().substring(0, 16)}`
  }

  /**
   * 生成区块ID
   */
  static blockId() {
    return `block-${this.v4().substring(0, 16)}`
  }

  /**
   * 计算UUID的哈希值
   */
  static hash(uuid) {
    return crypto.createHash('sha256').update(uuid).digest('hex')
  }

  /**
   * 从UUID提取时间戳（如果是时间戳UUID）
   */
  static extractTimestamp(uuid) {
    const parts = uuid.split('-')
    if (parts.length > 0) {
      const timestamp = parseInt(parts[0], 36)
      if (!isNaN(timestamp)) {
        return new Date(timestamp)
      }
    }
    return null
  }

  /**
   * 生成一致的哈希颜色（用于UI显示）
   */
  static colorFromUUID(uuid) {
    const hash = this.hash(uuid)
    const hue = parseInt(hash.substring(0, 4), 16) % 360
    const saturation = 70 + (parseInt(hash.substring(4, 8), 16) % 20)
    const lightness = 45 + (parseInt(hash.substring(8, 12), 16) % 15)
    return `hsl(${hue}, ${saturation}%, ${lightness}%)`
  }

  /**
   * 生成一致的缩写（用于头像显示）
   */
  static abbreviationFromUUID(uuid) {
    const chars = uuid.replace(/-/g, '').toUpperCase().substring(0, 2)
    return chars
  }

  /**
   * 批量生成UUID
   * @param {number} count - 生成数量
   */
  static batch(count) {
    const uuids = []
    for (let i = 0; i < count; i++) {
      uuids.push(this.v4())
    }
    return uuids
  }

  /**
   * 生成唯一的事务ID
   */
  static transactionId() {
    const timestamp = Date.now().toString(36)
    const random = crypto.randomBytes(4).toString('hex')
    return `tx-${timestamp}-${random}`
  }

  /**
   * 生成签名ID
   */
  static signatureId() {
    return `sig-${this.v4().substring(0, 20)}`
  }

  /**
   * 从UUID中移除横杠
   */
  static withoutDashes(uuid) {
    return uuid.replace(/-/g, '')
  }

  /**
   * 格式化UUID（添加横杠）
   */
  static format(uuid) {
    // 格式：xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
    const clean = this.withoutDashes(uuid)
    if (clean.length !== 32) return uuid

    return [
      clean.substring(0, 8),
      clean.substring(8, 12),
      clean.substring(12, 16),
      clean.substring(16, 20),
      clean.substring(20, 32),
    ].join('-')
  }

  /**
   * 比较两个UUID
   */
  static equals(uuid1, uuid2) {
    return this.withoutDashes(uuid1).toLowerCase() === this.withoutDashes(uuid2).toLowerCase()
  }

  /**
   * 检测UUID版本
   */
  static getVersion(uuid) {
    const clean = this.withoutDashes(uuid)
    if (clean.length !== 32) return null

    const versionChar = clean.charAt(12).toLowerCase()
    const version = parseInt(versionChar, 16)

    if (version >= 1 && version <= 8) {
      return version
    }
    return null
  }
}

/**
 * 哈希工具类
 */
class HashHelper {
  /**
   * SHA256哈希
   */
  static sha256(data) {
    return crypto
      .createHash('sha256')
      .update(typeof data === 'string' ? data : JSON.stringify(data))
      .digest('hex')
  }

  /**
   * SHA1哈希
   */
  static sha1(data) {
    return crypto
      .createHash('sha1')
      .update(typeof data === 'string' ? data : JSON.stringify(data))
      .digest('hex')
  }

  /**
   * MD5哈希
   */
  static md5(data) {
    return crypto
      .createHash('md5')
      .update(typeof data === 'string' ? data : JSON.stringify(data))
      .digest('hex')
  }

  /**
   * 快速哈希（用于一致性）
   */
  static fastHash(data) {
    let hash = 0
    const str = typeof data === 'string' ? data : JSON.stringify(data)

    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i)
      hash = (hash << 5) - hash + char
      hash = hash & hash // 转为32位整数
    }

    return Math.abs(hash).toString(16)
  }
}

module.exports = {
  UUIDHelper,
  HashHelper,
}
