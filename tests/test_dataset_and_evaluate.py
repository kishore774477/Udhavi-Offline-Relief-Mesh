from udhavi.dataset import AREAS, RESOURCE_TYPES, generate_synthetic_requests
from udhavi.evaluate import crdt_property_sweep, triage_sweep


def test_generate_synthetic_requests_shape():
    requests = generate_synthetic_requests(seed=1, n=50)
    assert len(requests) == 50
    for req in requests:
        assert req["area"] in AREAS
        assert req["resource_type"] in RESOURCE_TYPES
        assert 0 <= req["medical_urgency"] <= 3
        assert 1 <= req["people_affected"] <= 60


def test_generate_synthetic_requests_is_deterministic_per_seed():
    assert generate_synthetic_requests(seed=5, n=10) == generate_synthetic_requests(seed=5, n=10)


def test_crdt_property_sweep_all_pass():
    result = crdt_property_sweep(n_trials=100)
    assert result["all_passed"] is True
    assert result["commutative_passed"] == 100
    assert result["associative_passed"] == 100
    assert result["idempotent_passed"] == 100


def test_triage_sweep_ordering_always_holds():
    result = triage_sweep(seed=1, n=100)
    assert result["ordering_check"]["always_held"] is True
    assert result["ordering_check"]["comparisons"] == 200


def test_triage_sweep_tier_counts_sum_to_total():
    result = triage_sweep(seed=1, n=150)
    assert sum(result["tier_counts"].values()) == 150


def test_triage_sweep_top_requests_are_sorted_descending():
    result = triage_sweep(seed=1, n=150)
    scores = [r["score"] for r in result["top_requests"]]
    assert scores == sorted(scores, reverse=True)
