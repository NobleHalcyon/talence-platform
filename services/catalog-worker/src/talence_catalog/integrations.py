from __future__ import annotations

from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import asdict, dataclass
from typing import Any

import psycopg
from psycopg.types.json import Jsonb

from talence_catalog import __version__
from talence_catalog.config import WorkerConfig
from talence_catalog.database import PostgresCatalogStore
from talence_catalog.importer import run_live_import
from talence_catalog.normalize import normalize_sets
from talence_catalog.price_importer import run_price_import
from talence_catalog.provider.pricing import PricingProvider
from talence_catalog.provider.scryfall import ProviderResponseError, ScryfallProvider
from talence_catalog.store import CatalogStoreError


@dataclass(frozen=True, slots=True)
class IntegrationJob:
    id: str
    dataset: str
    trigger: str
    force: bool


class IntegrationQueueStore(PostgresCatalogStore):
    @contextmanager
    def dispatcher_lock(self) -> Iterator[bool]:
        """Hold a session lock through discovery/download, before import staging starts."""
        acquired = False
        try:
            with self._connection.transaction():
                row = self._connection.execute(
                    "SELECT pg_try_advisory_lock("
                    "hashtextextended('talence:integration-dispatch', 0))"
                ).fetchone()
                acquired = bool(row and row[0])
            yield acquired
        finally:
            if acquired:
                with self._connection.transaction():
                    self._connection.execute(
                        "SELECT pg_advisory_unlock("
                        "hashtextextended('talence:integration-dispatch', 0))"
                    )

    def dispatch_due(self) -> None:
        try:
            with self._connection.transaction():
                self._connection.execute("SELECT app_private.dispatch_integration_schedules()")
        except psycopg.Error as error:
            raise CatalogStoreError("Unable to dispatch integration schedules.") from error

    def next_job(self) -> IntegrationJob | None:
        payload = self._call_json(
            "SELECT app_private.next_integration_job()",
            {},
            operation="claim integration attempt",
        )
        job = payload.get("job")
        if job is None:
            return None
        if not isinstance(job, dict) or not isinstance(job.get("id"), str):
            raise CatalogStoreError("Invalid integration queue response.")
        if job.get("dataset") not in {
            "all_cards",
            "sets",
            "mtgjson_prices",
            "mtgjson_history",
            "tcgcsv_prices",
        }:
            raise CatalogStoreError("Invalid integration queue dataset.")
        if job.get("trigger") not in {"manual", "scheduled", "live"}:
            raise CatalogStoreError("Invalid integration queue trigger.")
        if not isinstance(job.get("force"), bool):
            raise CatalogStoreError("Invalid integration queue force flag.")
        return IntegrationJob(job["id"], job["dataset"], job["trigger"], job["force"])

    def _price_call(self, query: str, parameters: tuple[Any, ...]) -> Any:
        try:
            with self._connection.transaction():
                self._connection.execute("SET LOCAL statement_timeout = '6h'")
                row = self._connection.execute(query, parameters).fetchone()
                return row[0] if row else None
        except psycopg.Error as error:
            raise CatalogStoreError("Unable to process the pricing import transaction.") from error

    def begin_prices(self, job: IntegrationJob) -> None:
        self._price_call(
            "SELECT app_private.begin_price_import(%s::uuid, %s)", (job.id, __version__)
        )

    def prepare_prices(self, job: IntegrationJob, source_key: str) -> bool:
        return bool(
            self._price_call(
                "SELECT app_private.prepare_price_import(%s::uuid, %s)", (job.id, source_key)
            )
        )

    def stage_prices(self, job: IntegrationJob, rows: list[dict[str, Any]]) -> None:
        self._price_call(
            "SELECT app_private.stage_price_import(%s::uuid, %s)", (job.id, Jsonb(rows))
        )

    def finish_prices(self, job: IntegrationJob) -> None:
        self._price_call("SELECT app_private.finish_price_import(%s::uuid)", (job.id,))

    def stage_card_details(self, job: IntegrationJob, rows: list[dict[str, Any]]) -> None:
        self._price_call(
            "SELECT app_private.stage_card_details(%s::uuid, %s)", (job.id, Jsonb(rows))
        )

    def begin_sets(self, job: IntegrationJob) -> None:
        try:
            with self._connection.transaction():
                self._connection.execute(
                    "SELECT app_private.begin_set_integration(%s::uuid, %s)",
                    (job.id, __version__),
                )
        except psycopg.Error as error:
            raise CatalogStoreError("Unable to start the set metadata refresh.") from error

    def finish_sets(self, job: IntegrationJob, records: list[dict[str, Any]]) -> None:
        try:
            with self._connection.transaction():
                self._connection.execute(
                    "SELECT app_private.finish_set_integration(%s::uuid, %s)",
                    (job.id, Jsonb(records)),
                )
        except psycopg.Error as error:
            raise CatalogStoreError("Unable to commit the set metadata refresh.") from error

    def fail_job(self, job: IntegrationJob, *, summary: str | None = None) -> None:
        # Never persist exception text containing connection strings or provider bodies.
        try:
            with self._connection.transaction():
                self._connection.execute(
                    """
                    SELECT app_private.catalog_fail_import(id, 'integration_failed',
                      %s)
                    FROM public.catalog_import_runs
                    WHERE id = %s::uuid AND status IN ('queued', 'running')
                    """,
                    (
                        summary or "The refresh failed. Retry or inspect the worker diagnostics.",
                        job.id,
                    ),
                )
        except psycopg.Error as error:
            raise CatalogStoreError("Unable to record the failed integration attempt.") from error


def process_integration_queue(
    *,
    store: IntegrationQueueStore,
    provider: ScryfallProvider,
    config: WorkerConfig,
    limit: int = 4,
) -> dict[str, object]:
    if not 1 <= limit <= 20:
        raise ValueError("Integration queue limit must be between 1 and 20.")
    completed = 0
    failed = 0
    with store.dispatcher_lock() as acquired:
        if not acquired:
            return {"status": "busy", "completed": 0, "failed": 0}
        store.dispatch_due()
        for _ in range(limit):
            job = store.next_job()
            if job is None:
                break
            try:
                if job.dataset == "sets":
                    store.begin_sets(job)
                    records = normalize_sets(provider.fetch_sets())
                    store.finish_sets(job, [asdict(record) for record in records])
                elif job.dataset == "all_cards":
                    run_live_import(
                        provider=provider,
                        store=store,
                        config=config,
                        force=job.force,
                        queued_import_id=job.id,
                        trigger_type=job.trigger,
                    )
                elif job.dataset in {"mtgjson_prices", "mtgjson_history", "tcgcsv_prices"}:
                    with PricingProvider(config) as pricing:
                        run_price_import(job=job, store=store, provider=pricing, config=config)
                else:
                    raise ValueError("Unknown integration dataset.")
                completed += 1
            except Exception as error:
                if job.dataset in {
                    "mtgjson_prices",
                    "mtgjson_history",
                    "tcgcsv_prices",
                } and isinstance(error, ProviderResponseError):
                    store.fail_job(job, summary=str(error)[:500])
                else:
                    store.fail_job(job)
                failed += 1
    return {"status": "failed" if failed else "succeeded", "completed": completed, "failed": failed}
