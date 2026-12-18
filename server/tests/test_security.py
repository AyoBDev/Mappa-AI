import re

import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from app.security import hash_secret, new_pairing_code, new_token, require_reviewer

UNIQUENESS_SAMPLE = 1000
PAIRING_CODE_PATTERN = re.compile(r"^\d{6}$")


def test_hash_secret_is_deterministic_sha256_hex() -> None:
    assert hash_secret("abc") == hash_secret("abc")
    assert hash_secret("abc") != hash_secret("abd")
    assert hash_secret("abc") == "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"


def test_new_token_is_unique_across_1000_calls() -> None:
    tokens = {new_token() for _ in range(UNIQUENESS_SAMPLE)}
    assert len(tokens) == UNIQUENESS_SAMPLE


def test_new_pairing_code_is_six_digits() -> None:
    codes = [new_pairing_code() for _ in range(UNIQUENESS_SAMPLE)]
    assert all(PAIRING_CODE_PATTERN.match(code) for code in codes)


def test_new_pairing_code_is_unique_across_1000_calls() -> None:
    codes = {new_pairing_code() for _ in range(UNIQUENESS_SAMPLE)}
    assert len(codes) == UNIQUENESS_SAMPLE


def guarded_client(peer_host: str) -> TestClient:
    app = FastAPI()

    @app.get("/guarded", dependencies=[Depends(require_reviewer)])
    def guarded() -> dict[str, bool]:
        return {"ok": True}

    return TestClient(app, client=(peer_host, 50000))


def test_loopback_peer_without_forwarded_header_is_allowed() -> None:
    assert guarded_client("127.0.0.1").get("/guarded").status_code == 200


def test_ipv6_loopback_peer_is_allowed() -> None:
    assert guarded_client("::1").get("/guarded").status_code == 200


def test_proxy_forwarding_loopback_is_allowed() -> None:
    response = guarded_client("127.0.0.1").get("/guarded", headers={"X-Forwarded-For": "127.0.0.1"})
    assert response.status_code == 200


def test_forwarded_lan_client_is_rejected() -> None:
    response = guarded_client("127.0.0.1").get("/guarded", headers={"X-Forwarded-For": "172.20.10.3"})
    assert response.status_code == 403


def test_spoofed_leftmost_forwarded_value_is_rejected() -> None:
    response = guarded_client("127.0.0.1").get(
        "/guarded", headers={"X-Forwarded-For": "127.0.0.1, 172.20.10.3"}
    )
    assert response.status_code == 403


def test_non_loopback_peer_without_header_is_rejected() -> None:
    assert guarded_client("172.20.10.3").get("/guarded").status_code == 403


@pytest.mark.parametrize("host", ["172.20.10.3", "192.168.0.9"])
def test_rejection_uses_error_body_shape(host: str) -> None:
    response = guarded_client(host).get("/guarded")
    assert response.json()["detail"]["code"] == "forbidden"
