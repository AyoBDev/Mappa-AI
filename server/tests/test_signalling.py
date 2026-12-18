"""WebRTC signalling over WebSockets: a phone and a laptop viewer swap offers, answers and candidates."""

from contextlib import ExitStack, contextmanager

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from tests.conftest import LAN_PEER, LOOPBACK_PEER
from tests.session_helpers import PairedSession, create_paired_session, create_session

CLOSE_UNAUTHORISED = 4401
CLOSE_FORBIDDEN = 4403
CLOSE_NOT_FOUND = 4404
CLOSE_REPLACED = 4409

OFFER = {"type": "offer", "sdp": "v=0 fake-offer"}
ANSWER = {"type": "answer", "sdp": "v=0 fake-answer"}
CANDIDATE = {"type": "candidate", "candidate": {"candidate": "candidate:1 1 udp 1 192.168.0.20 5000 typ host"}}
READY = {"type": "ready"}
PEER_JOINED = {"type": "peer-joined"}


def signal_path(session_id: str, role: str) -> str:
    return f"/api/signal/{session_id}?role={role}"


@contextmanager
def phone_socket(phone: TestClient, paired: PairedSession):
    """An authenticated phone socket, positioned after the server's ready message."""
    with phone.websocket_connect(signal_path(paired.session_id, "phone")) as socket:
        socket.send_json({"type": "auth", "phoneSecret": paired.phone_secret})
        assert socket.receive_json() == READY
        yield socket


@contextmanager
def viewer_socket(laptop: TestClient, paired: PairedSession, headers: dict | None = None):
    with laptop.websocket_connect(signal_path(paired.session_id, "viewer"), headers=headers or {}) as socket:
        assert socket.receive_json() == READY
        yield socket


def expect_close(socket, code: int) -> None:
    with pytest.raises(WebSocketDisconnect) as closed:
        socket.receive_json()
    assert closed.value.code == code


class TestPhoneAuthentication:
    def test_a_phone_that_never_sends_auth_is_closed_with_4401(self, laptop: TestClient, phone: TestClient):
        paired = create_paired_session(laptop, phone)

        with phone.websocket_connect(signal_path(paired.session_id, "phone")) as socket:
            socket.send_json(OFFER)
            expect_close(socket, CLOSE_UNAUTHORISED)

    def test_a_wrong_secret_is_closed_with_4401(self, laptop: TestClient, phone: TestClient):
        paired = create_paired_session(laptop, phone)

        with phone.websocket_connect(signal_path(paired.session_id, "phone")) as socket:
            socket.send_json({"type": "auth", "phoneSecret": "not-the-secret"})
            expect_close(socket, CLOSE_UNAUTHORISED)

    def test_a_session_that_was_never_paired_cannot_be_joined(self, laptop: TestClient, phone: TestClient):
        created = create_session(laptop)

        with phone.websocket_connect(signal_path(created.session_id, "phone")) as socket:
            socket.send_json({"type": "auth", "phoneSecret": "anything"})
            expect_close(socket, CLOSE_UNAUTHORISED)

    def test_a_phone_cannot_join_an_ended_session(self, laptop: TestClient, phone: TestClient):
        paired = create_paired_session(laptop, phone)
        laptop.post(f"/api/capture-sessions/{paired.session_id}/end")

        with phone.websocket_connect(signal_path(paired.session_id, "phone")) as socket:
            socket.send_json({"type": "auth", "phoneSecret": paired.phone_secret})
            expect_close(socket, CLOSE_UNAUTHORISED)

    def test_a_valid_auth_is_acknowledged_with_ready(self, laptop: TestClient, phone: TestClient):
        paired = create_paired_session(laptop, phone)

        with phone_socket(phone, paired):
            pass


class TestViewerGuard:
    def test_a_viewer_from_a_lan_address_is_rejected(self, laptop: TestClient, phone: TestClient):
        paired = create_paired_session(laptop, phone)

        with phone.websocket_connect(signal_path(paired.session_id, "viewer")) as socket:
            expect_close(socket, CLOSE_FORBIDDEN)

    def test_a_proxied_request_from_a_lan_client_is_rejected(self, laptop: TestClient, phone: TestClient):
        """The Vite proxy connects from loopback but appends the real client to X-Forwarded-For."""
        paired = create_paired_session(laptop, phone)
        lan_client_header = {"x-forwarded-for": LAN_PEER[0]}

        with laptop.websocket_connect(
            signal_path(paired.session_id, "viewer"), headers=lan_client_header
        ) as socket:
            expect_close(socket, CLOSE_FORBIDDEN)

    def test_a_spoofed_left_most_forwarded_address_does_not_help(self, laptop: TestClient, phone: TestClient):
        paired = create_paired_session(laptop, phone)
        spoofed = {"x-forwarded-for": f"{LOOPBACK_PEER[0]}, {LAN_PEER[0]}"}

        with laptop.websocket_connect(signal_path(paired.session_id, "viewer"), headers=spoofed) as socket:
            expect_close(socket, CLOSE_FORBIDDEN)

    def test_a_proxied_request_from_the_laptop_itself_is_accepted(self, laptop: TestClient, phone: TestClient):
        paired = create_paired_session(laptop, phone)

        with viewer_socket(laptop, paired, headers={"x-forwarded-for": LOOPBACK_PEER[0]}):
            pass

    def test_an_unknown_session_is_closed_with_4404(self, laptop: TestClient):
        with laptop.websocket_connect(signal_path("no-such-session", "viewer")) as socket:
            expect_close(socket, CLOSE_NOT_FOUND)

    def test_an_unknown_role_is_rejected(self, laptop: TestClient, phone: TestClient):
        paired = create_paired_session(laptop, phone)

        with pytest.raises(WebSocketDisconnect):
            with laptop.websocket_connect(signal_path(paired.session_id, "spectator")):
                pass


class TestForwarding:
    def test_offer_answer_and_candidates_go_to_the_other_peer_unchanged(
        self, laptop: TestClient, phone: TestClient
    ):
        paired = create_paired_session(laptop, phone)

        with ExitStack() as stack:
            phone_ws = stack.enter_context(phone_socket(phone, paired))
            viewer_ws = stack.enter_context(viewer_socket(laptop, paired))
            assert phone_ws.receive_json() == PEER_JOINED

            phone_ws.send_json(OFFER)
            assert viewer_ws.receive_json() == OFFER
            viewer_ws.send_json(ANSWER)
            assert phone_ws.receive_json() == ANSWER
            phone_ws.send_json(CANDIDATE)
            assert viewer_ws.receive_json() == CANDIDATE
            viewer_ws.send_json(CANDIDATE)
            assert phone_ws.receive_json() == CANDIDATE

    def test_a_message_is_never_echoed_back_to_its_sender(self, laptop: TestClient, phone: TestClient):
        paired = create_paired_session(laptop, phone)

        with phone_socket(phone, paired) as phone_ws, viewer_socket(laptop, paired) as viewer_ws:
            assert phone_ws.receive_json() == PEER_JOINED
            phone_ws.send_json(OFFER)
            assert viewer_ws.receive_json() == OFFER
            viewer_ws.send_json(ANSWER)

            assert phone_ws.receive_json() == ANSWER

    def test_messages_never_cross_into_another_session(self, laptop: TestClient, phone: TestClient):
        first = create_paired_session(laptop, phone)
        second = create_paired_session(laptop, phone)

        with ExitStack() as stack:
            first_phone = stack.enter_context(phone_socket(phone, first))
            stack.enter_context(viewer_socket(laptop, first))
            second_phone = stack.enter_context(phone_socket(phone, second))
            second_viewer = stack.enter_context(viewer_socket(laptop, second))
            assert second_phone.receive_json() == PEER_JOINED

            first_phone.send_json({"type": "offer", "sdp": "first-session-offer"})
            second_phone.send_json({"type": "offer", "sdp": "second-session-offer"})

            assert second_viewer.receive_json() == {"type": "offer", "sdp": "second-session-offer"}

    def test_unknown_message_types_are_not_forwarded(self, laptop: TestClient, phone: TestClient):
        paired = create_paired_session(laptop, phone)

        with phone_socket(phone, paired) as phone_ws, viewer_socket(laptop, paired) as viewer_ws:
            assert phone_ws.receive_json() == PEER_JOINED
            phone_ws.send_json({"type": "run-this", "payload": "x"})
            phone_ws.send_json(OFFER)

            assert viewer_ws.receive_json() == OFFER

    def test_a_message_with_no_peer_connected_is_dropped_without_error(
        self, laptop: TestClient, phone: TestClient
    ):
        paired = create_paired_session(laptop, phone)

        with phone_socket(phone, paired) as phone_ws:
            phone_ws.send_json(OFFER)
            with viewer_socket(laptop, paired) as viewer_ws:
                assert phone_ws.receive_json() == PEER_JOINED
                phone_ws.send_json(CANDIDATE)
                assert viewer_ws.receive_json() == CANDIDATE


class TestPeerJoined:
    def test_the_phone_is_told_when_the_viewer_joins(self, laptop: TestClient, phone: TestClient):
        paired = create_paired_session(laptop, phone)

        with phone_socket(phone, paired) as phone_ws:
            with viewer_socket(laptop, paired):
                assert phone_ws.receive_json() == PEER_JOINED

    def test_the_phone_is_told_when_it_joins_after_the_viewer(self, laptop: TestClient, phone: TestClient):
        paired = create_paired_session(laptop, phone)

        with viewer_socket(laptop, paired):
            with phone_socket(phone, paired) as phone_ws:
                assert phone_ws.receive_json() == PEER_JOINED

    def test_the_viewer_is_never_sent_peer_joined(self, laptop: TestClient, phone: TestClient):
        paired = create_paired_session(laptop, phone)

        with phone_socket(phone, paired) as phone_ws, viewer_socket(laptop, paired) as viewer_ws:
            assert phone_ws.receive_json() == PEER_JOINED
            phone_ws.send_json(OFFER)

            assert viewer_ws.receive_json() == OFFER


class TestViewerReady:
    """A viewer that reconnected asks the server to prompt the phone to offer again."""

    VIEWER_READY = {"type": "viewer-ready"}

    def test_viewer_ready_reaches_the_phone_as_peer_joined(self, laptop: TestClient, phone: TestClient):
        paired = create_paired_session(laptop, phone)

        with phone_socket(phone, paired) as phone_ws, viewer_socket(laptop, paired) as viewer_ws:
            assert phone_ws.receive_json() == PEER_JOINED  # from the viewer joining

            viewer_ws.send_json(self.VIEWER_READY)

            assert phone_ws.receive_json() == PEER_JOINED

    def test_viewer_ready_is_not_passed_on_as_itself(self, laptop: TestClient, phone: TestClient):
        paired = create_paired_session(laptop, phone)

        with phone_socket(phone, paired) as phone_ws, viewer_socket(laptop, paired) as viewer_ws:
            assert phone_ws.receive_json() == PEER_JOINED
            viewer_ws.send_json(self.VIEWER_READY)
            assert phone_ws.receive_json() == PEER_JOINED
            viewer_ws.send_json(OFFER_MARKER := {"type": "candidate", "candidate": None})

            assert phone_ws.receive_json() == OFFER_MARKER  # nothing else was queued in between

    def test_viewer_ready_never_crosses_into_another_session(self, laptop: TestClient, phone: TestClient):
        first = create_paired_session(laptop, phone)
        second = create_paired_session(laptop, phone)

        with ExitStack() as stack:
            first_phone = stack.enter_context(phone_socket(phone, first))
            first_viewer = stack.enter_context(viewer_socket(laptop, first))
            second_phone = stack.enter_context(phone_socket(phone, second))
            second_viewer = stack.enter_context(viewer_socket(laptop, second))
            assert first_phone.receive_json() == PEER_JOINED
            assert second_phone.receive_json() == PEER_JOINED

            first_viewer.send_json(self.VIEWER_READY)
            assert first_phone.receive_json() == PEER_JOINED
            second_viewer.send_json({"type": "candidate", "candidate": None})

            # The second phone's next message is the second viewer's candidate, not a stray peer-joined.
            assert second_phone.receive_json() == {"type": "candidate", "candidate": None}

    def test_a_phone_cannot_send_viewer_ready(self, laptop: TestClient, phone: TestClient):
        paired = create_paired_session(laptop, phone)

        with phone_socket(phone, paired) as phone_ws, viewer_socket(laptop, paired) as viewer_ws:
            assert phone_ws.receive_json() == PEER_JOINED
            phone_ws.send_json(self.VIEWER_READY)
            phone_ws.send_json(OFFER)

            assert viewer_ws.receive_json() == OFFER  # the viewer only sees the offer

    def test_viewer_ready_with_no_phone_connected_is_dropped_without_error(
        self, laptop: TestClient, phone: TestClient
    ):
        paired = create_paired_session(laptop, phone)

        with viewer_socket(laptop, paired) as viewer_ws:
            viewer_ws.send_json(self.VIEWER_READY)
            viewer_ws.send_json({"type": "bye"})  # the socket is still healthy


class TestReplacement:
    def test_a_second_phone_socket_replaces_the_first(self, laptop: TestClient, phone: TestClient):
        paired = create_paired_session(laptop, phone)

        with viewer_socket(laptop, paired) as viewer_ws:
            with phone_socket(phone, paired) as old_phone:
                assert old_phone.receive_json() == PEER_JOINED
                with phone_socket(phone, paired) as new_phone:
                    expect_close(old_phone, CLOSE_REPLACED)
                    assert new_phone.receive_json() == PEER_JOINED
                    viewer_ws.send_json(ANSWER)
                    assert new_phone.receive_json() == ANSWER

    def test_a_second_viewer_socket_replaces_the_first_and_the_phone_re_offers(
        self, laptop: TestClient, phone: TestClient
    ):
        paired = create_paired_session(laptop, phone)

        with phone_socket(phone, paired) as phone_ws:
            with viewer_socket(laptop, paired) as old_viewer:
                assert phone_ws.receive_json() == PEER_JOINED
                with viewer_socket(laptop, paired) as new_viewer:
                    expect_close(old_viewer, CLOSE_REPLACED)
                    assert phone_ws.receive_json() == PEER_JOINED
                    phone_ws.send_json(OFFER)
                    assert new_viewer.receive_json() == OFFER


class TestPeerLeft:
    def test_the_viewer_is_told_when_the_phone_disconnects(self, laptop: TestClient, phone: TestClient):
        paired = create_paired_session(laptop, phone)

        with viewer_socket(laptop, paired) as viewer_ws:
            with phone_socket(phone, paired):
                pass
            assert viewer_ws.receive_json() == {"type": "peer-left"}

    def test_a_replaced_phone_socket_does_not_tell_the_viewer_the_phone_left(
        self, laptop: TestClient, phone: TestClient
    ):
        paired = create_paired_session(laptop, phone)

        with viewer_socket(laptop, paired) as viewer_ws:
            with phone_socket(phone, paired) as old_phone:
                assert old_phone.receive_json() == PEER_JOINED
                with phone_socket(phone, paired) as new_phone:
                    expect_close(old_phone, CLOSE_REPLACED)
                    new_phone.send_json(OFFER)
                    assert viewer_ws.receive_json() == OFFER


class TestEndingTheSession:
    def test_end_sends_bye_to_both_peers_and_closes_both_sockets(self, laptop: TestClient, phone: TestClient):
        paired = create_paired_session(laptop, phone)

        with phone_socket(phone, paired) as phone_ws, viewer_socket(laptop, paired) as viewer_ws:
            assert phone_ws.receive_json() == PEER_JOINED

            assert laptop.post(f"/api/capture-sessions/{paired.session_id}/end").status_code == 200

            assert phone_ws.receive_json() == {"type": "bye"}
            assert viewer_ws.receive_json() == {"type": "bye"}
            with pytest.raises(WebSocketDisconnect):
                phone_ws.receive_json()
            with pytest.raises(WebSocketDisconnect):
                viewer_ws.receive_json()

    def test_ending_a_session_with_nobody_connected_is_fine(self, laptop: TestClient, phone: TestClient):
        paired = create_paired_session(laptop, phone)

        assert laptop.post(f"/api/capture-sessions/{paired.session_id}/end").status_code == 200

    def test_ending_one_session_leaves_another_connected(self, laptop: TestClient, phone: TestClient):
        ended = create_paired_session(laptop, phone)
        kept = create_paired_session(laptop, phone)

        with phone_socket(phone, kept) as kept_phone, viewer_socket(laptop, kept) as kept_viewer:
            assert kept_phone.receive_json() == PEER_JOINED
            laptop.post(f"/api/capture-sessions/{ended.session_id}/end")

            kept_phone.send_json(OFFER)
            assert kept_viewer.receive_json() == OFFER
