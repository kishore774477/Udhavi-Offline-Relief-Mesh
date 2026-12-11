from udhavi.triage import compute_priority


def test_severe_medical_large_group_is_critical():
    result = compute_priority({
        "resource_type": "medical", "medical_urgency": 3, "people_affected": 50, "hours_since_request": 2,
    })
    assert result["tier"] == "critical"
    assert result["score"] >= 70


def test_minor_supplies_small_group_is_low():
    result = compute_priority({
        "resource_type": "supplies", "medical_urgency": 0, "people_affected": 2, "hours_since_request": 0,
    })
    assert result["tier"] == "low"


def test_score_is_clamped_to_0_100():
    result = compute_priority({
        "resource_type": "medical", "medical_urgency": 3, "people_affected": 10_000, "hours_since_request": 10_000,
    })
    assert result["score"] == 100


def test_unknown_resource_type_defaults_sanely():
    result = compute_priority({"resource_type": "unknown-thing", "medical_urgency": 0, "people_affected": 1})
    assert result["breakdown"]["base_resource_weight"] == 10


def test_aging_increases_score_for_otherwise_identical_requests():
    fresh = compute_priority({"resource_type": "water", "medical_urgency": 0, "people_affected": 5, "hours_since_request": 0})
    old = compute_priority({"resource_type": "water", "medical_urgency": 0, "people_affected": 5, "hours_since_request": 24})
    assert old["score"] > fresh["score"]


def test_medical_outranks_supplies_at_equal_scale_and_urgency():
    medical = compute_priority({"resource_type": "medical", "medical_urgency": 0, "people_affected": 5, "hours_since_request": 0})
    supplies = compute_priority({"resource_type": "supplies", "medical_urgency": 0, "people_affected": 5, "hours_since_request": 0})
    assert medical["score"] > supplies["score"]


def test_breakdown_sums_to_the_unclamped_score_components():
    result = compute_priority({"resource_type": "food", "medical_urgency": 1, "people_affected": 4, "hours_since_request": 3})
    b = result["breakdown"]
    assert result["score"] == round(
        b["base_resource_weight"] + b["medical_urgency_component"] + b["scale_component"] + b["aging_component"], 1
    )
