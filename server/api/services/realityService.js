import { createHash, randomUUID } from 'node:crypto';
import { getStore } from '../../common/storeFactory.js';
import { InMemoryStore } from '../../consciousness/persistence/InMemoryStore.js';
import { DNASigilRealityEncoding } from '../../consciousness/dna-sigil-reality-encoding.js';

function prefix(identity) {
  const key = createHash('sha256').update(JSON.stringify([identity.iss, identity.sub])).digest('hex');
  return 'reflection:' + key + ':';
}

export default {
  async encodeReality(identity, reality) {
    // The encoder has working maps for each new reality. Commit the finished
    // record, including the submitted data, in one write under its owner's key.
    const encoder = new DNASigilRealityEncoding({ store: new InMemoryStore() });
    const encoded = await encoder.encodeRealityWithDNASigil({ ...reality, id: randomUUID() });
    const record = { ...encoded, originalRealityId: reality.id, data: reality.data ?? null };
    await getStore().set(prefix(identity) + record.id, record);
    return record;
  },
  getEncodedReality(identity, id) {
    return getStore().get(prefix(identity) + id);
  },
  async recent(identity) {
    return getStore().recentReflections(prefix(identity));
  }
};
