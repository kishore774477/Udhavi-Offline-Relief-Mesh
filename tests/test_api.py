from fastapi.testclient import TestClient

from udhavi.server import create_app


def _client():
    return TestClient(create_app())


def test_meta_endpoint():
    r = _client().get("/api/meta")
    assert r.status_code == 200
    assert r.json()["name"] == "Udhavi"


def test_crdt_verify_endpoint():
    r = _client().get("/api/crdt/verify?trials=50")
    assert r.status_code == 200
    data = r.json()
    assert data["trials"] == 50
    assert data["all_passed"] is True


def test_triage_sweep_endpoint():
    r = _client().get("/api/triage/sweep?n=50")
    assert r.status_code == 200
    data = r.json()
    assert data["n_requests"] == 50
    assert "tier_counts" in data


def test_dashboard_is_served():
    r = _client().get("/web/index.html")
    assert r.status_code == 200
    assert "Udhavi" in r.text


def test_service_worker_and_manifest_are_served():
    r1 = _client().get("/web/service-worker.js")
    assert r1.status_code == 200
    r2 = _client().get("/web/manifest.json")
    assert r2.status_code == 200
