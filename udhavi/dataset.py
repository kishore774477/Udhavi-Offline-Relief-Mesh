"""Synthetic relief-request dataset generator -- inspired by the
Chennai floods (real locality names), with none of the graphic detail:
just the structured fields the triage scorer and CRDT demo need.
"""
import random

AREAS = ["Velachery", "Tambaram", "Chromepet", "Adyar", "Mylapore", "Pallikaranai", "Perungudi", "Saidapet"]
RESOURCE_TYPES = ["medical", "water", "food", "shelter", "supplies"]


def generate_synthetic_requests(seed: int = 1, n: int = 100) -> list:
    rng = random.Random(seed)
    requests = []
    for i in range(n):
        requests.append({
            "id": f"req-{i}",
            "area": rng.choice(AREAS),
            "resource_type": rng.choice(RESOURCE_TYPES),
            "medical_urgency": rng.choices([0, 1, 2, 3], weights=[40, 30, 20, 10])[0],
            "people_affected": rng.randint(1, 60),
            "hours_since_request": round(rng.uniform(0, 48), 1),
        })
    return requests
