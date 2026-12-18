from fastapi.testclient import TestClient

from app.config import Settings


def test_list_domain_packs(client: TestClient) -> None:
    body = client.get("/api/domain-packs").json()
    assert sorted(p["id"] for p in body) == ["emergency", "government", "insurance", "telecom"]
    government = next(p for p in body if p["id"] == "government")
    assert government["name"] == "Government / Infrastructure"
    assert government["promptCount"] == 6


def test_get_full_domain_pack_uses_camel_case(client: TestClient) -> None:
    body = client.get("/api/domain-packs/telecom").json()
    assert body["id"] == "telecom"
    assert body["prompts"][0] == {
        "phrase": "utility pole", "classKey": "utility_pole_candidate", "label": "utility pole candidate",
        "matchTerms": ["pole"],
    }
    assert "Signal strength" in body["cannotConclude"]
    assert "workflowActions" in body


def test_unknown_domain_pack_is_404(client: TestClient) -> None:
    response = client.get("/api/domain-packs/military")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"


def test_domain_packs_are_readable_from_the_lan(app) -> None:
    with TestClient(app, client=("172.20.10.3", 50000)) as lan_client:
        assert lan_client.get("/api/domain-packs").status_code == 200


def test_evidence_returns_the_jpeg(seeded_client: TestClient) -> None:
    detail = seeded_client.get("/api/observations/D-001").json()
    response = seeded_client.get(detail["evidenceUrl"])
    assert response.status_code == 200
    assert response.headers["content-type"] == "image/jpeg"
    assert response.content[:2] == b"\xff\xd8"


def test_evidence_unknown_id_is_404(client: TestClient) -> None:
    assert client.get("/api/evidence/NOPE").status_code == 404


def test_evidence_with_a_missing_file_is_404(seeded_client: TestClient, settings: Settings) -> None:
    (settings.evidence_dir / "D-001.jpg").unlink()
    assert seeded_client.get("/api/evidence/E-D-001").status_code == 404


def test_evidence_path_cannot_escape_the_evidence_folder(seeded_client, seeded_db, settings: Settings) -> None:
    (settings.data_dir / "secret.txt").write_text("secret")
    seeded_db.execute("UPDATE evidence_assets SET storage_path = '../secret.txt' WHERE id = 'E-D-001'")
    seeded_db.commit()
    assert seeded_client.get("/api/evidence/E-D-001").status_code == 404


def test_evidence_is_reviewer_only(seeded_client: TestClient) -> None:
    with TestClient(seeded_client.app, client=("172.20.10.3", 50000)) as lan_client:
        assert lan_client.get("/api/evidence/E-D-001").status_code == 403
