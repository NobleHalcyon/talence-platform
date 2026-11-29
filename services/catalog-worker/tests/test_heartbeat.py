import json
import os
import tempfile
from pathlib import Path

import pytest

from talence_catalog.heartbeat import WorkerHeartbeat


def test_heartbeat_is_live_during_work_and_cleans_up_on_failure() -> None:
    with tempfile.TemporaryDirectory() as directory:
        path = Path(directory) / "integration-worker.json"
        with pytest.raises(RuntimeError), WorkerHeartbeat(path, interval=0.02) as heartbeat:
            first = json.loads(path.read_text())
            assert first["pid"] == os.getpid()
            assert set(first) == {"schema_version", "pid", "heartbeat_at"}
            path.with_suffix(".stop").write_text("stop")
            assert heartbeat.stop_requested.wait(2)
            assert json.loads(path.read_text())["heartbeat_at"] >= first["heartbeat_at"]
            raise RuntimeError("simulated worker failure")
        assert not path.exists()
        assert not path.with_suffix(".stop").exists()


def test_cleanup_does_not_remove_another_workers_heartbeat() -> None:
    with tempfile.TemporaryDirectory() as directory:
        path = Path(directory) / "integration-worker.json"
        with WorkerHeartbeat(path, interval=60):
            path.write_text(json.dumps({"pid": os.getpid() + 1}))
        assert path.exists()


def test_unconfigured_heartbeat_does_not_create_a_thread() -> None:
    with WorkerHeartbeat(None) as heartbeat:
        assert heartbeat._thread is None
        assert not heartbeat.stop_requested.is_set()
