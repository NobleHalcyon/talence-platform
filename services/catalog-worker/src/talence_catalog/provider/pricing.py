from __future__ import annotations

import hashlib
import json
import re
import time
from collections.abc import Callable
from pathlib import Path
from typing import Any
from urllib.parse import urljoin, urlsplit

import httpx

from talence_catalog.config import WorkerConfig
from talence_catalog.download import DownloadResult, stream_to_file
from talence_catalog.provider.scryfall import ProviderResponseError, ProviderUnavailableError

MTGJSON_BASE = "https://mtgjson.com/api/v5"
TCGCSV_BASE = "https://tcgcsv.com"
ALLOWED_HOSTS = frozenset({"mtgjson.com", "www.mtgjson.com", "tcgcsv.com"})
TRANSIENT_STATUSES = frozenset({408, 429, 500, 502, 503, 504})


class PricingProvider:
    """Bounded worker-only downloads, verified caching, and provider-friendly pacing."""

    def __init__(
        self,
        config: WorkerConfig,
        *,
        client: httpx.Client | None = None,
        sleep: Callable[[float], None] = time.sleep,
        monotonic: Callable[[], float] = time.monotonic,
    ) -> None:
        self.config = config
        self._owns_client = client is None
        self._client = client or httpx.Client(timeout=config.request_timeout_seconds)
        self._sleep = sleep
        self._clock = monotonic
        self._last_request: float | None = None
        root = config.temporary_directory or Path("services/catalog-worker/artifacts")
        self.cache = root / "pricing-cache"
        self.cache.mkdir(parents=True, exist_ok=True)

    def __enter__(self) -> PricingProvider:
        return self

    def __exit__(self, *_: object) -> None:
        if self._owns_client:
            self._client.close()

    @staticmethod
    def _validate_url(url: str) -> None:
        parsed = urlsplit(url)
        if (
            parsed.scheme != "https"
            or parsed.hostname not in ALLOWED_HOSTS
            or parsed.username
            or parsed.password
            or parsed.port not in (None, 443)
        ):
            raise ProviderResponseError("Untrusted pricing download URL.")

    def _pace(self) -> None:
        now = self._clock()
        if self._last_request is not None:
            delay = max(0.11, self.config.metadata_minimum_interval_seconds) - (
                now - self._last_request
            )
            if delay > 0:
                self._sleep(delay)
        self._last_request = self._clock()

    def download(
        self,
        url: str,
        *,
        key: str | None = None,
        checksum: str | None = None,
        maximum_bytes: int | None = None,
    ) -> DownloadResult:
        self._validate_url(url)
        maximum = min(
            maximum_bytes or self.config.maximum_download_bytes, self.config.maximum_download_bytes
        )
        name = hashlib.sha256(url.encode()).hexdigest()
        path = self.cache / name
        stamp = self.cache / f"{name}.json"
        if key and path.is_file() and stamp.is_file() and path.stat().st_size <= maximum:
            try:
                meta = json.loads(stamp.read_text())
                with path.open("rb") as stream:
                    digest = hashlib.file_digest(stream, "sha256").hexdigest()
                if (
                    meta["key"] == key
                    and digest == meta["sha256"]
                    and (not checksum or digest == checksum)
                ):
                    return DownloadResult(path, path.stat().st_size, digest)
            except (OSError, ValueError, KeyError, TypeError):
                pass
        retry_after = 0.0
        for attempt in range(self.config.maximum_attempts):
            if attempt:
                self._sleep(max(retry_after, self.config.retry_base_seconds * 2 ** (attempt - 1)))
            target = url
            try:
                for _ in range(6):
                    self._validate_url(target)
                    self._pace()
                    with self._client.stream(
                        "GET",
                        target,
                        follow_redirects=False,
                        headers={
                            "User-Agent": self.config.user_agent,
                            "Accept": "application/json, application/gzip, text/plain, */*;q=0.8",
                            "Accept-Encoding": "identity",
                        },
                    ) as response:
                        if response.is_redirect:
                            target = urljoin(target, response.headers.get("location", ""))
                            continue
                        if response.status_code in TRANSIENT_STATUSES:
                            raw_retry = response.headers.get("retry-after", "0")
                            retry_after = min(float(raw_retry), 600) if raw_retry.isdigit() else 0
                            break
                        if response.status_code != 200:
                            raise ProviderResponseError(
                                f"Pricing provider returned HTTP {response.status_code}."
                            )
                        result = stream_to_file(response.iter_bytes(), path, maximum_bytes=maximum)
                        if checksum and result.sha256 != checksum:
                            path.unlink(missing_ok=True)
                            raise ProviderResponseError("Pricing file SHA-256 mismatch.")
                        stamp.write_text(json.dumps({"key": key, "sha256": result.sha256}))
                        return result
                else:
                    raise ProviderResponseError("Pricing redirect limit exceeded.")
            except httpx.TransportError:
                continue
        raise ProviderUnavailableError("Pricing provider failed after bounded retries.")

    def text(self, url: str) -> str:
        result = self.download(url, maximum_bytes=32_768)
        try:
            return result.path.read_text(encoding="utf-8").strip()
        except UnicodeError as error:
            raise ProviderResponseError("Pricing metadata is not UTF-8.") from error

    def json(self, url: str, *, key: str | None = None) -> dict[str, Any]:
        result = self.download(url, key=key, maximum_bytes=16_000_000)
        try:
            payload = json.loads(result.path.read_bytes(), parse_float=str)
        except (ValueError, UnicodeError) as error:
            result.path.unlink(missing_ok=True)
            result.path.with_name(f"{result.path.name}.json").unlink(missing_ok=True)
            raise ProviderResponseError("Pricing response is not valid JSON.") from error
        if not isinstance(payload, dict):
            result.path.unlink(missing_ok=True)
            result.path.with_name(f"{result.path.name}.json").unlink(missing_ok=True)
            raise ProviderResponseError("Pricing response must be an object.")
        return payload

    def checksum(self, filename: str) -> str:
        if filename not in {"AllIdentifiers", "AllPricesToday", "AllPrices"}:
            raise ValueError("Unsupported MTGJSON file.")
        value = self.text(f"{MTGJSON_BASE}/{filename}.json.gz.sha256")
        if not re.fullmatch(r"[0-9a-f]{64}", value):
            raise ProviderResponseError("Invalid MTGJSON checksum.")
        return value
