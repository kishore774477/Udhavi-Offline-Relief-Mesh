from udhavi.crdt import Node, materialize, merge


def test_create_and_materialize():
    node = Node("a")
    rid = node.create_record("request", status="open", people_affected=5)
    view = node.materialize()
    assert view[rid]["record_type"] == "request"
    assert view[rid]["status"] == "open"
    assert view[rid]["people_affected"] == 5


def test_later_update_wins_within_a_single_node():
    node = Node("a")
    rid = node.create_record("request", status="open")
    node.update_record(rid, status="assigned")
    node.update_record(rid, status="closed")
    assert node.materialize()[rid]["status"] == "closed"


def test_conflicting_concurrent_edits_resolve_by_timestamp():
    a = Node("node-a")
    rid = a.create_record("request", status="open")
    b = Node("node-b")
    b.map = merge(b.map, a.map)  # b learns about the record first

    # a updates, then (a little later) b updates the same field
    a.update_record(rid, status="assigned")
    b.update_record(rid, status="closed")

    merged = merge(a.map, b.map)
    # whichever update has the later timestamp wins -- b's update
    # happened after a's in this construction, so "closed" should win.
    assert materialize(merged)[rid]["status"] == "closed"


def test_merge_is_commutative():
    a = Node("a")
    a.create_record("request", status="open")
    b = Node("b")
    b.create_record("supply", status="available")
    assert merge(a.map, b.map) == merge(b.map, a.map)


def test_merge_is_associative():
    a, b, c = Node("a"), Node("b"), Node("c")
    a.create_record("request", status="open")
    b.create_record("supply", status="available")
    c.create_record("shelter", status="full")
    ab_c = merge(merge(a.map, b.map), c.map)
    a_bc = merge(a.map, merge(b.map, c.map))
    assert ab_c == a_bc


def test_merge_is_idempotent():
    a = Node("a")
    a.create_record("request", status="open")
    a.update_record(next(iter(a.map)), status="assigned")
    assert merge(a.map, a.map) == a.map


def test_merge_unions_records_from_both_replicas():
    a = Node("a")
    rid_a = a.create_record("request", status="open")
    b = Node("b")
    rid_b = b.create_record("supply", status="available")
    merged = merge(a.map, b.map)
    assert set(merged) == {rid_a, rid_b}


def test_two_devices_that_met_and_synced_converge_regardless_of_sync_direction():
    """Simulates the actual field scenario: two devices make independent
    offline edits, then sync when they meet -- the result must be the
    same no matter which device initiates the sync."""
    a = Node("a")
    rid = a.create_record("request", status="open", people_affected=10)
    b = Node("b")
    b.map = merge(b.map, a.map)
    a.update_record(rid, people_affected=12)
    b.update_record(rid, status="assigned")

    a_after = merge(a.map, b.map)
    b_after = merge(b.map, a.map)
    assert materialize(a_after) == materialize(b_after)
