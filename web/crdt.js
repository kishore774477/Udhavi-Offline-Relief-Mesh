// Mirrors udhavi/crdt.py's LWW-map CRDT exactly: the same timestamp
// tuple shape [physical_ms, node_id, counter] and the same per-field
// "keep the higher timestamp" merge rule. See the README for why only
// the Python side has randomized commutativity/associativity/
// idempotency verification in this build -- this file is the live
// browser implementation of the identical, documented algorithm.

function compareTimestamps(a, b) {
  if (a[0] !== b[0]) return a[0] - b[0];
  if (a[1] !== b[1]) return a[1] < b[1] ? -1 : 1;
  return a[2] - b[2];
}

function mergeMaps(mapA, mapB) {
  const merged = {};
  const recordIds = new Set([...Object.keys(mapA), ...Object.keys(mapB)]);
  for (const recordId of recordIds) {
    const fieldsA = mapA[recordId] || {};
    const fieldsB = mapB[recordId] || {};
    const fieldNames = new Set([...Object.keys(fieldsA), ...Object.keys(fieldsB)]);
    const mergedFields = {};
    for (const fieldName of fieldNames) {
      const ra = fieldsA[fieldName];
      const rb = fieldsB[fieldName];
      if (!ra) mergedFields[fieldName] = rb;
      else if (!rb) mergedFields[fieldName] = ra;
      else mergedFields[fieldName] = compareTimestamps(ra[1], rb[1]) >= 0 ? ra : rb;
    }
    merged[recordId] = mergedFields;
  }
  return merged;
}

function materialize(crdtMap) {
  const out = {};
  for (const [recordId, fields] of Object.entries(crdtMap)) {
    out[recordId] = {};
    for (const [fieldName, pair] of Object.entries(fields)) {
      out[recordId][fieldName] = pair[0];
    }
  }
  return out;
}

class CRDTNode {
  constructor(nodeId) {
    this.nodeId = nodeId;
    this.map = {}; // recordId -> { fieldName: [value, timestamp] }
    this.counter = 0;
  }

  nextTimestamp() {
    this.counter += 1;
    return [Date.now(), this.nodeId, this.counter];
  }

  createRecord(recordType, fields) {
    const recordId = crypto.randomUUID();
    this.map[recordId] = {};
    this.updateRecord(recordId, { record_type: recordType, ...fields });
    return recordId;
  }

  updateRecord(recordId, fields) {
    const record = this.map[recordId] || (this.map[recordId] = {});
    for (const [key, value] of Object.entries(fields)) {
      record[key] = [value, this.nextTimestamp()];
    }
  }

  mergeFrom(otherMap) {
    this.map = mergeMaps(this.map, otherMap);
  }

  materialize() {
    return materialize(this.map);
  }
}
