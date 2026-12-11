"""A Last-Write-Wins Map CRDT: each relief record is a map of fields,
each field an independently-timestamped LWW register. Merging two
replicas is a per-record, per-field "keep the higher timestamp" rule --
provably commutative, associative and idempotent (verified by the
randomized property sweep in `evaluate.py`, not just assumed), which is
exactly what lets two devices that met in the field, synced, and went
back offline end up holding the same data no matter which one synced
with whom first.

Timestamps are Hybrid-Logical-Clock-style tuples `(physical_ms,
node_id, counter)`: physical time orders first, `node_id` and `counter`
break ties deterministically so the merge result never depends on
which replica's edit happened to arrive first -- a real total order,
not "whoever syncs last wins."
"""
import time
import uuid


class Node:
    """One replica's local CRDT state, plus the machinery to produce
    fresh, totally-ordered timestamps for its own edits."""

    def __init__(self, node_id: str):
        self.node_id = node_id
        self.map = {}  # record_id -> {field_name: (value, timestamp)}
        self._counter = 0

    def _next_timestamp(self):
        self._counter += 1
        return (int(time.time() * 1000), self.node_id, self._counter)

    def create_record(self, record_type: str, **fields) -> str:
        record_id = str(uuid.uuid4())
        self.map[record_id] = {}
        self.update_record(record_id, record_type=record_type, **fields)
        return record_id

    def update_record(self, record_id: str, **fields) -> None:
        record = self.map.setdefault(record_id, {})
        for key, value in fields.items():
            record[key] = (value, self._next_timestamp())

    def merge_from(self, other_map: dict) -> None:
        self.map = merge(self.map, other_map)

    def materialize(self) -> dict:
        return materialize(self.map)


def merge(map_a: dict, map_b: dict) -> dict:
    """Commutative, associative, idempotent by construction: every
    (record_id, field) resolves independently to whichever register has
    the higher timestamp, and "higher timestamp wins" is itself
    commutative/associative/idempotent."""
    merged = {}
    for record_id in set(map_a) | set(map_b):
        fields_a = map_a.get(record_id, {})
        fields_b = map_b.get(record_id, {})
        merged_fields = {}
        for field_name in set(fields_a) | set(fields_b):
            ra = fields_a.get(field_name)
            rb = fields_b.get(field_name)
            if ra is None:
                merged_fields[field_name] = rb
            elif rb is None:
                merged_fields[field_name] = ra
            else:
                merged_fields[field_name] = ra if ra[1] >= rb[1] else rb
        merged[record_id] = merged_fields
    return merged


def materialize(crdt_map: dict) -> dict:
    """Drops timestamps -- just the current value per field, for display."""
    return {
        record_id: {field_name: value for field_name, (value, _ts) in fields.items()}
        for record_id, fields in crdt_map.items()
    }
