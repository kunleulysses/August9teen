/**
 * LevelDB SpiralStorageAdapter implementation.
 */
import { SpiralStorageAdapter } from './SpiralStorageAdapter.js';
import { Level } from 'level';

class LevelSpiralAdapter extends SpiralStorageAdapter {
  constructor(dbPath = process.env.SPIRAL_DB_PATH || './spiraldb') {
    super();
    this.dbPath = dbPath;
    this.db = null;
  }
  async init() {
    if (!this.db) this.db = new Level(this.dbPath, { valueEncoding: 'json' });
    await this.db.open();
  }
  async get(key) {
    try {
      return await this.db.get(key);
    } catch (e) {
      if (e.code === 'LEVEL_NOT_FOUND') return undefined;
      throw e;
    }
  }
  async set(key, value) {
    await this.db.put(key, value);
  }
  async del(key) {
    await this.db.del(key);
  }
  async keys(prefix = '') {
    const keys = [];
    for await (const k of this.db.keys({ gte: prefix, lte: prefix + '\xff' })) {
      keys.push(k);
    }
    return keys;
  }
}

export default LevelSpiralAdapter;