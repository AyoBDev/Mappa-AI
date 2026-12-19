"""scripts/dev.sh: the API is supervised on its own, so a dead API never takes Vite down.

The real API and Vite are replaced with stub commands (API_COMMAND, WEB_COMMAND), the readiness
probe with `true`, and the waits with tiny values, so the whole script runs in a second or two.
"""

import os
import signal
import subprocess
import time
from pathlib import Path

import pytest

REPO_ROOT = Path(__file__).resolve().parents[2]
DEV_SCRIPT = REPO_ROOT / "scripts" / "dev.sh"
WAIT_SECONDS = 15
MAX_RESTARTS = 5


class DevScriptRun:
    """One run of dev.sh with stub servers. Stubs record their pid and each start in files."""

    def __init__(self, tmp_path: Path, api_stub: str, web_stub: str):
        self.dir = tmp_path
        self.api_starts = tmp_path / "api_starts.txt"
        self.web_pid_file = tmp_path / "web.pid"
        self.api_pid_file = tmp_path / "api.pid"
        self.output_file = tmp_path / "dev_output.txt"
        fake_cert_maker = tmp_path / "fake_make_cert.sh"
        fake_cert_maker.write_text("#!/usr/bin/env bash\ntrue\n")
        fake_cert_maker.chmod(0o755)
        env = {
            **os.environ,
            "LAN_IP_COMMAND": "echo 192.168.0.50",
            "MAKE_CERT_COMMAND": str(fake_cert_maker),
            "CERT_DIR": str(tmp_path / "certs"),
            "MAPPA_LOG_DIR": str(tmp_path),
            "API_COMMAND": api_stub.format(starts=self.api_starts, pid=self.api_pid_file),
            "WEB_COMMAND": web_stub.format(pid=self.web_pid_file),
            "READY_CHECK_COMMAND": "true",
            "RESTART_DELAY_SECONDS": "0",
            "POLL_SECONDS": "0.1",
            "MAX_API_RESTARTS": str(MAX_RESTARTS),
            "RESTART_WINDOW_SECONDS": "60",
        }
        self.output = self.output_file.open("w")
        # Own process group, so the test can send Ctrl+C to the script like a terminal does.
        self.process = subprocess.Popen(
            ["bash", str(DEV_SCRIPT)],
            env=env,
            stdout=self.output,
            stderr=subprocess.STDOUT,
            start_new_session=True,
        )

    def text(self) -> str:
        return self.output_file.read_text()

    def api_start_count(self) -> int:
        return len(self.api_starts.read_text().split()) if self.api_starts.exists() else 0

    def wait_for(self, condition, description: str) -> None:
        deadline = time.time() + WAIT_SECONDS
        while time.time() < deadline:
            if condition():
                return
            time.sleep(0.05)
        raise AssertionError(f"Timed out waiting for {description}. Output was:\n{self.text()}")

    def pid_of(self, pid_file: Path) -> int:
        self.wait_for(pid_file.exists, f"{pid_file.name} to be written")
        return int(pid_file.read_text().strip())

    def script_is_running(self) -> bool:
        return self.process.poll() is None

    def press_ctrl_c(self) -> None:
        os.killpg(self.process.pid, signal.SIGINT)
        self.process.wait(timeout=WAIT_SECONDS)

    def cleanup(self) -> None:
        if self.script_is_running():
            os.killpg(self.process.pid, signal.SIGKILL)
        # Stubs may outlive a killed script; stop any that wrote a pid.
        for pid_file in (self.web_pid_file, self.api_pid_file):
            if pid_file.exists():
                kill_quietly(int(pid_file.read_text().strip()))
        self.output.close()


def kill_quietly(pid: int) -> None:
    try:
        os.kill(pid, signal.SIGKILL)
    except ProcessLookupError:
        pass


def is_alive(pid: int) -> bool:
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    return True


def wait_until_dead(run: DevScriptRun, pid: int) -> None:
    run.wait_for(lambda: not is_alive(pid), f"process {pid} to stop")


LONG_RUNNING_WEB = 'echo $$ > {pid}; exec sleep 300'
# Exits on its first start, then stays up: a one-off crash.
CRASH_ONCE_API = 'echo x >> {starts}; echo $$ > {pid}; [ "$(wc -l < {starts})" -le 1 ] && exit 1; exec sleep 300'
ALWAYS_CRASHING_API = 'echo x >> {starts}; exit 1'
LONG_RUNNING_API = 'echo x >> {starts}; echo $$ > {pid}; exec sleep 300'


@pytest.fixture
def start_dev_script(tmp_path):
    runs: list[DevScriptRun] = []

    def start(api_stub: str, web_stub: str = LONG_RUNNING_WEB) -> DevScriptRun:
        run = DevScriptRun(tmp_path, api_stub, web_stub)
        runs.append(run)
        return run

    yield start
    for run in runs:
        run.cleanup()


def test_an_api_that_exits_once_is_restarted_and_vite_keeps_running(start_dev_script):
    run = start_dev_script(CRASH_ONCE_API)
    web_pid = run.pid_of(run.web_pid_file)

    run.wait_for(lambda: run.api_start_count() >= 2, "the API to be started a second time")

    assert "API stopped; restarting in" in run.text()
    assert run.script_is_running()
    assert is_alive(web_pid)


def test_an_api_that_keeps_crashing_stops_being_restarted_and_vite_keeps_running(start_dev_script):
    run = start_dev_script(ALWAYS_CRASHING_API)
    web_pid = run.pid_of(run.web_pid_file)

    run.wait_for(lambda: "giving up" in run.text(), "the script to give up restarting the API")
    time.sleep(0.5)  # a further restart would show up as another start

    assert run.api_start_count() == 1 + MAX_RESTARTS
    assert run.text().count("API stopped; restarting in") == MAX_RESTARTS
    assert run.script_is_running()
    assert is_alive(web_pid)


def test_giving_up_tells_the_operator_where_the_log_is_and_that_the_page_stays_up(start_dev_script):
    run = start_dev_script(ALWAYS_CRASHING_API)

    run.wait_for(lambda: "giving up" in run.text(), "the script to give up restarting the API")

    assert "mappa-api.log" in run.text()
    assert "Vite is still running" in run.text()


def test_when_vite_exits_everything_is_stopped(start_dev_script):
    run = start_dev_script(LONG_RUNNING_API, web_stub='echo $$ > {pid}; sleep 1.5; exit 1')
    api_pid = run.pid_of(run.api_pid_file)

    run.wait_for(lambda: not run.script_is_running(), "the script to stop after Vite exited")

    wait_until_dead(run, api_pid)
    assert "Vite stopped" in run.text()


def test_vite_is_started_with_hot_reload_off_so_a_restart_does_not_reload_the_page(start_dev_script, tmp_path):
    env_file = tmp_path / "web_env.txt"
    web_stub = 'echo "$MAPPA_HOT_RELOAD" > ' + str(env_file) + '; echo $$ > {pid}; exec sleep 300'
    run = start_dev_script(LONG_RUNNING_API, web_stub=web_stub)
    run.pid_of(run.web_pid_file)

    run.wait_for(env_file.exists, "the Vite stub to record its environment")

    assert env_file.read_text().strip() == "off"


def test_ctrl_c_stops_both_servers(start_dev_script):
    run = start_dev_script(LONG_RUNNING_API)
    api_pid = run.pid_of(run.api_pid_file)
    web_pid = run.pid_of(run.web_pid_file)
    run.wait_for(lambda: "Ready." in run.text(), "the script to report ready")

    run.press_ctrl_c()

    wait_until_dead(run, api_pid)
    wait_until_dead(run, web_pid)


def test_the_restarted_api_is_stopped_by_ctrl_c_too(start_dev_script):
    run = start_dev_script(CRASH_ONCE_API)
    web_pid = run.pid_of(run.web_pid_file)
    run.wait_for(lambda: run.api_start_count() >= 2, "the API to be restarted")
    restarted_api_pid = run.pid_of(run.api_pid_file)
    run.wait_for(lambda: "Ready." in run.text(), "the script to report ready")

    run.press_ctrl_c()

    wait_until_dead(run, restarted_api_pid)
    wait_until_dead(run, web_pid)
