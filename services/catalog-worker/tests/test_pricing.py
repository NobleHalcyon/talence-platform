import gzip
import hashlib
import json
from dataclasses import replace
from datetime import date
from io import BytesIO
from unittest.mock import MagicMock

import httpx
import pytest

from talence_catalog.config import WorkerConfig
from talence_catalog.download import DownloadResult, DownloadSizeExceededError
from talence_catalog.integrations import IntegrationJob, IntegrationQueueStore
from talence_catalog.price_importer import (
    BoundedReader,
    IdentifierIndex,
    file_records,
    money,
    mtgjson_prices,
    run_price_import,
    tcgcsv_prices,
)
from talence_catalog.provider.pricing import MTGJSON_BASE, TCGCSV_BASE, PricingProvider
from talence_catalog.provider.scryfall import ProviderResponseError

PRINTING = "71000000-0000-4000-8000-000000000001"
SECOND = "71000000-0000-4000-8000-000000000002"
DAY = "2026-07-01"


def gz(path, data):
    path.write_bytes(gzip.compress(json.dumps({"meta": {"date": DAY}, "data": data}).encode()))
    return path


def identifiers(path):
    return gz(
        path,
        {
            "mtg-one": {
                "identifiers": {
                    "scryfallId": PRINTING,
                    "tcgplayerProductId": "123",
                    "tcgplayerEtchedProductId": "456",
                },
                "finishes": ["nonfoil", "foil", "etched"],
            },
            "mtg-two": {
                "identifiers": {"scryfallId": SECOND, "tcgplayerProductId": "123"},
                "finishes": ["nonfoil"],
            },
        },
    )


def test_money_preserves_missing_zero_and_decimal_precision():
    assert money(None) is None
    assert money(0) == "0.0000"
    assert money("0.1234") == "0.1234"


@pytest.mark.parametrize("value", [True, -1, "NaN", "Infinity", "10000000000", "bad"])
def test_invalid_prices_fail_without_creating_zero(value):
    with pytest.raises(ProviderResponseError):
        money(value)


def test_expansion_limit_and_truncated_gzip_fail(tmp_path):
    with pytest.raises(ProviderResponseError, match="size bound"):
        BoundedReader(BytesIO(b"abcdef"), maximum=3).read(5)
    path = gz(tmp_path / "broken.gz", {"a": {"value": "test"}})
    path.write_bytes(path.read_bytes()[:-5])
    with pytest.raises(ProviderResponseError, match="truncated"):
        list(file_records(path))


def test_exact_crosswalk_keeps_shared_products_and_etched_distinct(tmp_path):
    index = IdentifierIndex(tmp_path / "index.sqlite")
    try:
        index.build(identifiers(tmp_path / "ids.gz"))
        assert index.printing("mtg-one") == PRINTING
        assert index.printing("card name") is None
        assert sorted(index.products(123, "Normal")) == sorted(
            [(PRINTING, "nonfoil"), (SECOND, "nonfoil")]
        )
        assert index.products(456, "Foil") == [(PRINTING, "etched")]
        assert index.products(456, "Normal") == []
        rows = list(
            tcgcsv_prices(
                [
                    {
                        "productId": 456,
                        "subTypeName": "Foil",
                        "marketPrice": None,
                        "midPrice": "1.23",
                        "lowPrice": 0,
                    }
                ],
                index,
                f"{DAY}T20:00:00Z",
            )
        )
        assert {(r["price_kind"], r["amount"], r["finish"]) for r in rows} == {
            ("mid", "1.2300", "etched"),
            ("low", "0.0000", "etched"),
        }
        assert all(r["currency"] == "USD" and r["market"] == "tcgplayer" for r in rows)
    finally:
        index.close()


def test_mtgjson_history_keeps_market_kind_currency_and_actual_day(tmp_path):
    index = IdentifierIndex(tmp_path / "index.sqlite")
    try:
        index.build(identifiers(tmp_path / "ids.gz"))
        prices = gz(
            tmp_path / "prices.gz",
            {
                "mtg-one": {
                    "paper": {
                        "cardmarket": {
                            "currency": "EUR",
                            "retail": {"normal": {DAY: 2, "2026-06-30": 1, "2026-01-01": 3}},
                            "buylist": {"foil": {DAY: 0.5}},
                        }
                    }
                }
            },
        )
        today = list(mtgjson_prices(prices, index, as_of=date.fromisoformat(DAY), history=False))
        history = list(mtgjson_prices(prices, index, as_of=date.fromisoformat(DAY), history=True))
        assert len(today) == 2 and len(history) == 3
        assert all(r["currency"] == "EUR" and r["date_only"] for r in history)
        assert {r["price_kind"] for r in history} == {"retail", "buylist"}
        assert any(r["observed_at"] == "2026-06-30T00:00:00Z" for r in history)
    finally:
        index.close()


def test_price_worker_stages_bounded_batches_and_commits_only_after_validation(tmp_path):
    ids = identifiers(tmp_path / "ids.gz")
    prices = gz(
        tmp_path / "prices.gz",
        {
            "mtg-one": {
                "paper": {
                    "tcgplayer": {
                        "currency": "USD",
                        "retail": {"normal": {DAY: 2}, "foil": {DAY: 3}},
                    }
                }
            }
        },
    )
    provider = MagicMock(spec=PricingProvider)
    provider.json.return_value = {"meta": {"date": DAY}}
    provider.checksum.side_effect = lambda name: name + "-digest"
    provider.download.side_effect = lambda url, **_: DownloadResult(
        ids if "Identifiers" in url else prices, 100, "digest"
    )
    store = MagicMock(spec=IntegrationQueueStore)
    store.prepare_prices.return_value = True
    batches = []
    store.stage_prices.side_effect = lambda _, rows: batches.append(list(rows))
    job = IntegrationJob("job", "mtgjson_prices", "manual", False)
    run_price_import(
        job=job,
        store=store,
        provider=provider,
        config=replace(WorkerConfig.from_environment({}), batch_size=1),
    )
    assert [len(batch) for batch in batches] == [1, 1]
    store.finish_prices.assert_called_once_with(job)
    store.prepare_prices.return_value = False
    store.finish_prices.reset_mock()
    provider.download.reset_mock()
    run_price_import(
        job=job, store=store, provider=provider, config=WorkerConfig.from_environment({})
    )
    provider.download.assert_not_called()
    store.finish_prices.assert_not_called()


def test_changed_generation_cannot_publish_partially_staged_prices(tmp_path):
    ids = identifiers(tmp_path / "ids.gz")
    prices = gz(
        tmp_path / "prices.gz",
        {"mtg-one": {"paper": {"tcgplayer": {"currency": "USD", "retail": {"normal": {DAY: 2}}}}}},
    )
    provider = MagicMock(spec=PricingProvider)
    provider.json.return_value = {"meta": {"date": DAY}}
    provider.checksum.side_effect = ["original", "ids", "changed"]
    provider.download.side_effect = [
        DownloadResult(ids, 1, "ids"),
        DownloadResult(prices, 1, "original"),
    ]
    store = MagicMock(spec=IntegrationQueueStore)
    store.prepare_prices.return_value = True
    with pytest.raises(ProviderResponseError, match="changed"):
        run_price_import(
            job=IntegrationJob("job", "mtgjson_prices", "manual", False),
            store=store,
            provider=provider,
            config=replace(WorkerConfig.from_environment({}), batch_size=1),
        )
    store.stage_prices.assert_called_once()
    store.finish_prices.assert_not_called()


@pytest.mark.parametrize("changed", [False, True])
def test_tcgcsv_import_uses_magic_groups_and_publishes_one_complete_build(tmp_path, changed):
    ids = identifiers(tmp_path / "ids.gz")
    provider = MagicMock(spec=PricingProvider)
    provider.text.side_effect = [
        f"{DAY}T20:00:00+0000",
        f"{DAY}T{21 if changed else 20}:00:00+0000",
    ]
    provider.checksum.return_value = "identifiers-digest"
    provider.download.return_value = DownloadResult(ids, 100, "identifiers-digest")
    provider.json.side_effect = [
        {"success": True, "results": [{"groupId": 1}, {"groupId": 2}]},
        {
            "success": True,
            "results": [{"productId": 123, "subTypeName": "Normal", "marketPrice": "2.34"}],
        },
        {
            "success": True,
            "results": [{"productId": 456, "subTypeName": "Foil", "marketPrice": "3.45"}],
        },
    ]
    store = MagicMock(spec=IntegrationQueueStore)
    store.prepare_prices.return_value = True
    rows = []
    store.stage_prices.side_effect = lambda _, batch: rows.extend(batch)
    job = IntegrationJob("job", "tcgcsv_prices", "manual", False)
    args = dict(
        job=job,
        store=store,
        provider=provider,
        config=replace(WorkerConfig.from_environment({}), batch_size=1),
    )
    if changed:
        with pytest.raises(ProviderResponseError, match="changed"):
            run_price_import(**args)
        store.finish_prices.assert_not_called()
    else:
        run_price_import(**args)
        store.finish_prices.assert_called_once_with(job)
    assert len(rows) == 3
    assert {r["finish"] for r in rows} == {"nonfoil", "etched"}
    assert all(r["observed_at"] == f"{DAY}T20:00:00+00:00" and not r["date_only"] for r in rows)
    assert [call.args[0] for call in provider.json.call_args_list] == [
        f"{TCGCSV_BASE}/tcgplayer/1/groups",
        f"{TCGCSV_BASE}/tcgplayer/1/1/prices",
        f"{TCGCSV_BASE}/tcgplayer/1/2/prices",
    ]
    assert all(
        call.kwargs["key"] == f"{DAY}T20:00:00+00:00" for call in provider.json.call_args_list
    )


@pytest.mark.parametrize("invalid", [b"{invalid", b"[]"])
def test_invalid_json_is_not_reused_from_cache(tmp_path, invalid):
    responses = iter([invalid, b'{"success": true, "results": []}'])
    with (
        httpx.Client(
            transport=httpx.MockTransport(lambda _: httpx.Response(200, content=next(responses)))
        ) as client,
        PricingProvider(
            replace(WorkerConfig.from_environment({}), temporary_directory=tmp_path),
            client=client,
            sleep=lambda _: None,
        ) as provider,
    ):
        with pytest.raises(ProviderResponseError):
            provider.json(f"{TCGCSV_BASE}/tcgplayer/1/groups", key="build")
        assert provider.json(f"{TCGCSV_BASE}/tcgplayer/1/groups", key="build")["success"] is True


def test_http_cache_integrity_pacing_and_retry(tmp_path):
    calls = []
    delays = []

    def handle(request):
        calls.append(request)
        assert "Talence" in request.headers["user-agent"]
        if len(calls) == 1:
            return httpx.Response(503, headers={"retry-after": "1"})
        return httpx.Response(200, content=b"valid data")

    config = replace(WorkerConfig.from_environment({}), temporary_directory=tmp_path)
    with (
        httpx.Client(transport=httpx.MockTransport(handle)) as client,
        PricingProvider(
            config, client=client, sleep=delays.append, monotonic=lambda: 0.0
        ) as provider,
    ):
        digest = hashlib.sha256(b"valid data").hexdigest()
        first = provider.download(
            f"{MTGJSON_BASE}/AllPricesToday.json.gz", key="v1", checksum=digest
        )
        provider.download(f"{MTGJSON_BASE}/AllPricesToday.json.gz", key="v1", checksum=digest)
        assert len(calls) == 2
        assert 1 in delays and 0.11 in delays
        first.path.write_bytes(b"tampered")
        provider.download(f"{MTGJSON_BASE}/AllPricesToday.json.gz", key="v1", checksum=digest)
        assert len(calls) == 3


@pytest.mark.parametrize(
    "response, message",
    [
        (httpx.Response(302, headers={"location": "https://untrusted.example/data"}), "Untrusted"),
        (httpx.Response(403), "HTTP 403"),
        (httpx.Response(200, content=b"wrong checksum"), "SHA-256"),
    ],
)
def test_http_rejects_untrusted_and_invalid_sources(tmp_path, response, message):
    with (
        httpx.Client(transport=httpx.MockTransport(lambda _: response)) as client,
        PricingProvider(
            replace(WorkerConfig.from_environment({}), temporary_directory=tmp_path),
            client=client,
            sleep=lambda _: None,
        ) as provider,
        pytest.raises(ProviderResponseError, match=message),
    ):
        provider.download(f"{MTGJSON_BASE}/AllPricesToday.json.gz", checksum="0" * 64)


def test_http_size_bound(tmp_path):
    with (
        httpx.Client(
            transport=httpx.MockTransport(lambda _: httpx.Response(200, content=b"12345"))
        ) as client,
        PricingProvider(
            replace(WorkerConfig.from_environment({}), temporary_directory=tmp_path),
            client=client,
        ) as provider,
        pytest.raises(DownloadSizeExceededError),
    ):
        provider.download(f"{MTGJSON_BASE}/AllPricesToday.json.gz", maximum_bytes=2)
