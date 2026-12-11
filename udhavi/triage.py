"""Deterministic, fully-explainable triage scoring -- not a trained
model, the same choice as every other "AI model" in this series that
needed to be auditable (Saarthi's rules engine, Mentora's BKT): a
relief coordinator deciding who gets help first needs to see exactly
why one request outranks another, not trust a black box during a
flood.
"""
RESOURCE_BASE_WEIGHT = {
    "medical": 40, "water": 25, "food": 20, "shelter": 20, "supplies": 10,
}


def compute_priority(request: dict) -> dict:
    medical_urgency = request.get("medical_urgency", 0)       # 0-3
    people_affected = request.get("people_affected", 1)
    hours_since = request.get("hours_since_request", 0.0)
    resource_type = request.get("resource_type", "supplies")

    base = RESOURCE_BASE_WEIGHT.get(resource_type, 10)
    urgency_component = medical_urgency * 15                   # 0-45
    scale_component = min(20, people_affected * 0.5)            # capped so one huge number doesn't dominate
    aging_component = min(15, hours_since * 1.5)                # requests waiting longer creep up, capped

    score = max(0, min(100, round(base + urgency_component + scale_component + aging_component, 1)))

    if score >= 70:
        tier = "critical"
    elif score >= 45:
        tier = "high"
    elif score >= 25:
        tier = "medium"
    else:
        tier = "low"

    return {
        "score": score,
        "tier": tier,
        "breakdown": {
            "base_resource_weight": base,
            "medical_urgency_component": urgency_component,
            "scale_component": round(scale_component, 1),
            "aging_component": round(aging_component, 1),
        },
    }
