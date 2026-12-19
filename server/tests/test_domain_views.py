import json
import sqlite3
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from tests.conftest import insert_observation

CASES_PATH = Path(__file__).resolve().parents[2] / "shared" / "domain_view_cases.json"
CASES = json.loads(CASES_PATH.read_text(encoding="utf-8"))
DOMAINS = ["government", "insurance", "telecom", "emergency"]


def case_id(case: dict) -> str:
    return f"{case['domain']}-{case['observation']['classKey']}"


@pytest.mark.parametrize("case", CASES, ids=case_id)
def test_domain_view_matches_shared_case(client: TestClient, db: sqlite3.Connection, case: dict) -> None:
    observation = case["observation"]
    insert_observation(db, observation["id"], observation["classKey"], observation["label"])
    response = client.get(
        f"/api/observations/{observation['id']}/domain-view", params={"domain": case["domain"]}
    )
    assert response.status_code == 200
    body = response.json()
    assert body["observationId"] == observation["id"]
    assert body["domain"] == case["domain"]
    for key, expected in case["expected"].items():
        assert body[key] == expected


@pytest.mark.parametrize("domain", DOMAINS)
def test_domain_view_reports_pack_version_and_limits(
    client: TestClient, db: sqlite3.Connection, domain: str
) -> None:
    insert_observation(db, "V-001", "standing_water_candidate", "possible standing water")
    body = client.get("/api/observations/V-001/domain-view", params={"domain": domain}).json()
    assert body["packVersion"] == ("1.3.0" if domain == "telecom" else "1.2.0")
    assert body["canConclude"]
    assert body["cannotConclude"]
    assert body["requiredInputs"]


def dump_database(db: sqlite3.Connection) -> list[tuple]:
    tables = [
        row["name"]
        for row in db.execute("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
    ]
    return [tuple(tuple(row) for row in db.execute(f"SELECT * FROM {table} ORDER BY 1")) for table in tables]


def test_fetching_all_four_views_does_not_change_the_database(
    client: TestClient, db: sqlite3.Connection
) -> None:
    insert_observation(db, "V-002", "road_surface_damage_candidate", "possible pothole")
    row_before = tuple(db.execute("SELECT * FROM observations WHERE id = 'V-002'").fetchone())
    database_before = dump_database(db)
    for domain in DOMAINS:
        body = client.get("/api/observations/V-002/domain-view", params={"domain": domain}).json()
        assert body["observationId"] == "V-002"
    assert tuple(db.execute("SELECT * FROM observations WHERE id = 'V-002'").fetchone()) == row_before
    assert dump_database(db) == database_before


def test_domain_view_unknown_observation_is_404_error_body(client: TestClient) -> None:
    response = client.get("/api/observations/NOPE/domain-view", params={"domain": "government"})
    assert response.status_code == 404
    error = response.json()["error"]
    assert error["code"] == "not_found"
    assert error["requestId"]


def test_domain_view_unknown_domain_is_422(client: TestClient, db: sqlite3.Connection) -> None:
    insert_observation(db, "V-003", "standing_water_candidate", "possible standing water")
    response = client.get("/api/observations/V-003/domain-view", params={"domain": "military"})
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "validation_error"
