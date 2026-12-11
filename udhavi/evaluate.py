"""Two measured checks, not assumed ones: that the CRDT actually obeys
the three laws every CRDT must satisfy (commutativity, associativity,
idempotency) under randomized merge scenarios across simulated devices
with independent edit histories, and that the triage scorer's
weighting produces the ordering a relief coordinator would actually
expect, not just a plausible-looking formula.
"""
import random

from .crdt import Node, merge
from .dataset import generate_synthetic_requests
from .triage import compute_priority


def _random_node_history(node_id: str, seed: int, n_edits: int = 20) -> Node:
    rng = random.Random(seed)
    node = Node(node_id)
    record_ids = []
    for i in range(n_edits):
        if not record_ids or rng.random() < 0.3:
            rid = node.create_record(
                "request",
                status=rng.choice(["open", "assigned", "closed"]),
                resource_type=rng.choice(["medical", "water", "food", "shelter", "supplies"]),
                people_affected=rng.randint(1, 50),
                notes=f"edit-{i}",
            )
            record_ids.append(rid)
        else:
            rid = rng.choice(record_ids)
            node.update_record(rid, status=rng.choice(["open", "assigned", "closed"]), notes=f"edit-{i}")
    return node


def crdt_property_sweep(n_trials: int = 200) -> dict:
    commutative_failures, associative_failures, idempotent_failures = [], [], []

    for trial in range(n_trials):
        node_a = _random_node_history("node-a", seed=trial * 3)
        node_b = _random_node_history("node-b", seed=trial * 3 + 1)
        node_c = _random_node_history("node-c", seed=trial * 3 + 2)

        if merge(node_a.map, node_b.map) != merge(node_b.map, node_a.map):
            commutative_failures.append(trial)

        ab_c = merge(merge(node_a.map, node_b.map), node_c.map)
        a_bc = merge(node_a.map, merge(node_b.map, node_c.map))
        if ab_c != a_bc:
            associative_failures.append(trial)

        if merge(node_a.map, node_a.map) != node_a.map:
            idempotent_failures.append(trial)

    return {
        "trials": n_trials,
        "commutative_passed": n_trials - len(commutative_failures),
        "associative_passed": n_trials - len(associative_failures),
        "idempotent_passed": n_trials - len(idempotent_failures),
        "all_passed": not (commutative_failures or associative_failures or idempotent_failures),
    }


def triage_sweep(seed: int = 1, n: int = 200) -> dict:
    requests = generate_synthetic_requests(seed=seed, n=n)
    tier_counts = {"critical": 0, "high": 0, "medium": 0, "low": 0}
    scored = []
    for req in requests:
        result = compute_priority(req)
        tier_counts[result["tier"]] += 1
        scored.append({**req, **result})

    # Ordering sanity check: a severe-medical, large-group request should
    # always outrank a no-urgency, small-group supplies request -- measured
    # across many random instances of each, not assumed from the formula.
    rng = random.Random(seed + 999)
    comparisons = held = 0
    for _ in range(200):
        medical = {
            "resource_type": "medical", "medical_urgency": 3,
            "people_affected": rng.randint(20, 60), "hours_since_request": rng.uniform(0, 48),
        }
        supplies = {
            "resource_type": "supplies", "medical_urgency": 0,
            "people_affected": rng.randint(1, 5), "hours_since_request": rng.uniform(0, 24),
        }
        comparisons += 1
        if compute_priority(medical)["score"] > compute_priority(supplies)["score"]:
            held += 1

    return {
        "n_requests": n,
        "tier_counts": tier_counts,
        "ordering_check": {"comparisons": comparisons, "held": held, "always_held": held == comparisons},
        "top_requests": sorted(scored, key=lambda r: -r["score"])[:10],
    }
