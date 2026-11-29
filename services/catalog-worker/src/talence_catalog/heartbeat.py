"""Optional local service presence; contains no database or provider credentials."""

from __future__ import annotations

import json
import os
from datetime import UTC, datetime
from pathlib import Path
from threading import Event, Thread
from typing import Self


class WorkerHeartbeat:
    def __init__(self, path: Path | None, *, interval: float = 5.0) -> None:
        self.path = path
        self.interval = interval
        self.stop_requested = Event()
        self._closed = Event()
        self._thread: Thread | None = None

    def __enter__(self) -> Self:
        if self.path is not None:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            self._write()
            self._thread = Thread(target=self._run, daemon=True, name="worker-heartbeat")
            self._thread.start()
        return self

    def __exit__(self, *_: object) -> None:
        self._closed.set()
        if self._thread is not None:
            self._thread.join(timeout=self.interval + 1)
        if self.path is not None:
            try:
                payload = json.loads(self.path.read_text(encoding="utf-8"))
                if payload.get("pid") == os.getpid():
                    self.path.unlink(missing_ok=True)
                    self.path.with_suffix(".stop").unlink(missing_ok=True)
            except (OSError, ValueError):
                pass

    def _write(self) -> None:
        assert self.path is not None
        temporary = self.path.with_suffix(f".{os.getpid()}.tmp")
        temporary.write_text(
            json.dumps(
                {
                    "schema_version": 1,
                    "pid": os.getpid(),
                    "heartbeat_at": datetime.now(UTC).isoformat(),
                }
            ),
            encoding="utf-8",
        )
        temporary.replace(self.path)

    def _run(self) -> None:
        assert self.path is not None
        while not self._closed.wait(self.interval):
            if self.path.with_suffix(".stop").exists():
                self.stop_requested.set()
            try:
                self._write()
            except OSError:
                # A failed heartbeat expires instead of claiming the worker is online.
                return
