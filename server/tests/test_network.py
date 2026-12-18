from pathlib import Path

from app.network import cert_text_covers_ip, certificate_covers_ip

CERT_TEXT = """
        X509v3 Subject Alternative Name:
            DNS:localhost, IP Address:127.0.0.1, IP Address:0:0:0:0:0:0:0:1, IP Address:192.168.0.6
"""


def test_cert_text_covers_an_ip_in_the_alternative_names() -> None:
    assert cert_text_covers_ip(CERT_TEXT, "192.168.0.6")
    assert cert_text_covers_ip(CERT_TEXT, "127.0.0.1")


def test_cert_text_does_not_cover_a_different_ip() -> None:
    assert not cert_text_covers_ip(CERT_TEXT, "172.20.10.3")


def test_cert_text_does_not_match_an_ip_that_is_only_a_prefix() -> None:
    assert not cert_text_covers_ip(CERT_TEXT, "192.168.0.60")
    assert not cert_text_covers_ip(CERT_TEXT, "192.168.0.")


def test_no_lan_ip_is_never_covered() -> None:
    assert not cert_text_covers_ip(CERT_TEXT, None)


def test_missing_certificate_file_is_not_covered(tmp_path: Path) -> None:
    assert certificate_covers_ip(tmp_path / "cert.pem", "192.168.0.6") is False
