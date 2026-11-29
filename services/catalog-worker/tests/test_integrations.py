import json
from contextlib import nullcontext
from pathlib import Path
from unittest.mock import MagicMock, patch

from talence_catalog.config import WorkerConfig
from talence_catalog.integrations import (
    IntegrationJob,
    IntegrationQueueStore,
    process_integration_queue,
)
from talence_catalog.provider.scryfall import ScryfallProvider


def setup_queue(jobs):
    store = MagicMock(spec=IntegrationQueueStore)
    store.dispatcher_lock.return_value = nullcontext(True)
    store.next_job.side_effect = [*jobs, None]
    return store


def test_set_scope_never_downloads_bulk(sets_fixture_path: Path):
    job = IntegrationJob("test-run", "sets", "manual", False)
    store = setup_queue([job])
    provider = MagicMock(spec=ScryfallProvider)
    provider.fetch_sets.return_value = json.loads(sets_fixture_path.read_text())
    result = process_integration_queue(
        store=store, provider=provider, config=WorkerConfig.from_environment({})
    )
    assert result["completed"] == 1
    store.begin_sets.assert_called_once_with(job)
    store.finish_sets.assert_called_once()
    assert store.finish_sets.call_args.args[1][0]["set_id"]
    provider.download_bulk.assert_not_called()
    provider.discover_all_cards.assert_not_called()


def test_failure_is_logged_and_next_job_still_runs(sets_fixture_path: Path):
    first = IntegrationJob("first", "sets", "manual", False)
    second = IntegrationJob("second", "sets", "scheduled", False)
    store = setup_queue([first, second])
    provider = MagicMock(spec=ScryfallProvider)
    provider.fetch_sets.side_effect = [
        RuntimeError("private provider body"),
        json.loads(sets_fixture_path.read_text()),
    ]
    result = process_integration_queue(
        store=store, provider=provider, config=WorkerConfig.from_environment({})
    )
    assert result == {"status": "failed", "completed": 1, "failed": 1}
    store.fail_job.assert_called_once_with(first)
    assert store.finish_sets.call_args.args[0] == second


def test_full_scope_preserves_trigger_force_and_queued_identity():
    job = IntegrationJob("queued-run", "all_cards", "scheduled", True)
    store = setup_queue([job])
    provider = MagicMock(spec=ScryfallProvider)
    config = WorkerConfig.from_environment({})
    with patch("talence_catalog.integrations.run_live_import") as run:
        process_integration_queue(store=store, provider=provider, config=config)
    run.assert_called_once_with(
        provider=provider,
        store=store,
        config=config,
        force=True,
        queued_import_id="queued-run",
        trigger_type="scheduled",
    )
    store.finish_sets.assert_not_called()


def test_busy_worker_never_dispatches_or_fetches():
    store = setup_queue([])
    store.dispatcher_lock.return_value = nullcontext(False)
    provider = MagicMock(spec=ScryfallProvider)
    assert (
        process_integration_queue(
            store=store, provider=provider, config=WorkerConfig.from_environment({})
        )["status"]
        == "busy"
    )
    store.dispatch_due.assert_not_called()
    provider.fetch_sets.assert_not_called()


def test_empty_sets_fail_without_committing():
    job = IntegrationJob("empty-run", "sets", "manual", False)
    store = setup_queue([job])
    provider = MagicMock(spec=ScryfallProvider)
    provider.fetch_sets.return_value = []
    process_integration_queue(
        store=store, provider=provider, config=WorkerConfig.from_environment({})
    )
    store.fail_job.assert_called_once_with(job)
    store.finish_sets.assert_not_called()
