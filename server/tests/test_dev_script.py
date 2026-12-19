"""scripts/dev.sh: LAN IP detection, certificate regeneration and the printed URLs.

The script is run with `--check`, which does everything except start the servers. The LAN IP
lookup and the certificate generator are replaced through environment variables, so no network
or mkcert is needed.
"""

import os
import shutil
import subprocess
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
DEV_SCRIPT = REPO_ROOT / "scripts" / "dev.sh"
MAKE_CERT_SCRIPT = REPO_ROOT / "scripts" / "make_cert.sh"
LAN_IP = "192.168.0.50"
OTHER_IP = "192.168.43.7"

needs_openssl = pytest.mark.skipif(shutil.which("openssl") is None, reason="openssl is not installed")


def write_certificate(cert_dir: Path, ip: str) -> None:
    """A throwaway self-signed certificate whose alternative names include `ip`."""
    cert_dir.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [
            "openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
            "-subj", "/CN=localhost",
            "-addext", f"subjectAltName=DNS:localhost,IP:127.0.0.1,IP:{ip}",
            "-keyout", str(cert_dir / "key.pem"), "-out", str(cert_dir / "cert.pem"),
        ],
        check=True,
        capture_output=True,
    )


@pytest.fixture
def fake_cert_maker(tmp_path: Path) -> Path:
    """A stand-in for make_cert.sh that records the IP it was asked to cover."""
    script = tmp_path / "fake_make_cert.sh"
    script.write_text('#!/usr/bin/env bash\necho "$LAN_IP" >> "$CERT_MAKER_LOG"\n')
    script.chmod(0o755)
    return script


@pytest.fixture
def cert_maker_log(tmp_path: Path) -> Path:
    return tmp_path / "cert_maker_calls.txt"


def run_check(
    tmp_path: Path,
    fake_cert_maker: Path,
    cert_maker_log: Path,
    lan_ip_command: str,
    cert_dir: Path | None = None,
) -> subprocess.CompletedProcess:
    env = {
        **os.environ,
        "LAN_IP_COMMAND": lan_ip_command,
        "MAKE_CERT_COMMAND": str(fake_cert_maker),
        "CERT_DIR": str(cert_dir or tmp_path / "certs"),
        "CERT_MAKER_LOG": str(cert_maker_log),
    }
    return subprocess.run(
        ["bash", str(DEV_SCRIPT), "--check"], env=env, capture_output=True, text=True, timeout=60
    )


def cert_maker_calls(cert_maker_log: Path) -> list[str]:
    return cert_maker_log.read_text().split() if cert_maker_log.exists() else []


def test_the_scripts_are_valid_bash():
    for script in (DEV_SCRIPT, MAKE_CERT_SCRIPT):
        assert subprocess.run(["bash", "-n", str(script)], capture_output=True).returncode == 0


def test_without_a_lan_ip_it_says_to_join_the_hotspot_and_stops(tmp_path, fake_cert_maker, cert_maker_log):
    result = run_check(tmp_path, fake_cert_maker, cert_maker_log, lan_ip_command="true")

    assert result.returncode != 0
    assert "Join the hotspot first" in result.stdout + result.stderr
    assert cert_maker_calls(cert_maker_log) == []


@needs_openssl
def test_a_certificate_that_covers_the_ip_is_kept(tmp_path, fake_cert_maker, cert_maker_log):
    write_certificate(tmp_path / "certs", LAN_IP)

    result = run_check(tmp_path, fake_cert_maker, cert_maker_log, lan_ip_command=f"echo {LAN_IP}")

    assert result.returncode == 0, result.stderr
    assert cert_maker_calls(cert_maker_log) == []
    assert f"covers {LAN_IP}" in result.stdout


@needs_openssl
def test_a_certificate_for_an_old_ip_is_regenerated_for_the_new_one(tmp_path, fake_cert_maker, cert_maker_log):
    write_certificate(tmp_path / "certs", OTHER_IP)

    result = run_check(tmp_path, fake_cert_maker, cert_maker_log, lan_ip_command=f"echo {LAN_IP}")

    assert result.returncode == 0, result.stderr
    assert cert_maker_calls(cert_maker_log) == [LAN_IP]
    assert f"Regenerating the certificate for {LAN_IP}" in result.stdout


def test_a_missing_certificate_is_generated(tmp_path, fake_cert_maker, cert_maker_log):
    result = run_check(tmp_path, fake_cert_maker, cert_maker_log, lan_ip_command=f"echo {LAN_IP}")

    assert result.returncode == 0, result.stderr
    assert cert_maker_calls(cert_maker_log) == [LAN_IP]


def test_it_prints_the_public_url_the_phone_page_and_the_demo_page(tmp_path, fake_cert_maker, cert_maker_log):
    result = run_check(tmp_path, fake_cert_maker, cert_maker_log, lan_ip_command=f"echo {LAN_IP}")

    assert f"PUBLIC_APP_URL=https://{LAN_IP}:5173" in result.stdout
    assert f"https://{LAN_IP}:5173/pair" in result.stdout
    assert "https://localhost:5173/demo" in result.stdout
    assert "https://localhost:5173/command" in result.stdout


def test_check_mode_does_not_start_any_server(tmp_path, fake_cert_maker, cert_maker_log):
    result = run_check(tmp_path, fake_cert_maker, cert_maker_log, lan_ip_command=f"echo {LAN_IP}")

    assert "servers not started" in result.stdout
