from __future__ import annotations

import gzip
import re
import sqlite3
import tempfile
from collections.abc import Iterator
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import TYPE_CHECKING, Any, BinaryIO
from uuid import UUID

import ijson  # type: ignore[import-untyped]

from talence_catalog.config import WorkerConfig
from talence_catalog.provider.pricing import MTGJSON_BASE, TCGCSV_BASE, PricingProvider
from talence_catalog.provider.scryfall import ProviderResponseError

if TYPE_CHECKING:
    from talence_catalog.integrations import IntegrationJob, IntegrationQueueStore

FINISHES = {"normal": "nonfoil", "nonfoil": "nonfoil", "foil": "foil", "etched": "etched"}
PRICE_FIELDS = {
    "marketPrice": "market",
    "lowPrice": "low",
    "midPrice": "mid",
    "highPrice": "high",
    "directLowPrice": "direct_low",
}
MAX_EXPANDED_BYTES = 8_000_000_000
MAX_PRICE_POINTS = 100_000_000


class BoundedReader:
    def __init__(self, stream: BinaryIO | gzip.GzipFile, maximum: int = MAX_EXPANDED_BYTES) -> None:
        self.stream = stream
        self.count = 0
        self.maximum = maximum

    def read(self, size: int = -1) -> bytes:
        # ijson uses bounded reads; never permit a caller to read an entire bulk file.
        chunk = self.stream.read(65_536 if size < 0 else min(size, 65_536))
        self.count += len(chunk)
        if self.count > self.maximum:
            raise ProviderResponseError("Expanded pricing file exceeds its size bound.")
        return chunk


def file_records(path: Path) -> Iterator[tuple[str, dict[str, Any]]]:
    count = 0
    try:
        with gzip.open(path, "rb") as stream:
            for key, value in ijson.kvitems(BoundedReader(stream), "data"):
                if not isinstance(key, str) or not isinstance(value, dict):
                    raise ProviderResponseError("Invalid MTGJSON data record.")
                count += 1
                if count > 2_000_000:
                    raise ProviderResponseError("MTGJSON record bound exceeded.")
                yield key, value
    except (OSError, EOFError, ValueError, ijson.JSONError) as error:
        raise ProviderResponseError("Malformed or truncated MTGJSON gzip/JSON file.") from error
    if not count:
        raise ProviderResponseError("MTGJSON file contains no records.")


def metadata_date(path: Path) -> date:
    try:
        with gzip.open(path, "rb") as stream:
            meta = next(ijson.items(BoundedReader(stream), "meta"))
        return parse_day(meta["date"])
    except (
        OSError,
        EOFError,
        ValueError,
        KeyError,
        TypeError,
        StopIteration,
        ijson.JSONError,
    ) as error:
        raise ProviderResponseError("MTGJSON file metadata is invalid.") from error


def parse_day(value: Any) -> date:
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        raise ProviderResponseError("Invalid pricing observation date.")
    try:
        result = date.fromisoformat(value)
    except ValueError as error:
        raise ProviderResponseError("Invalid pricing observation date.") from error
    if result > datetime.now(UTC).date():
        raise ProviderResponseError("Pricing observation date is in the future.")
    return result


def money(value: Any) -> str | None:
    if value is None:
        return None
    if isinstance(value, bool):
        raise ProviderResponseError("Invalid price amount.")
    try:
        amount = Decimal(str(value))
        if not amount.is_finite() or amount < 0 or amount >= Decimal("10000000000"):
            raise InvalidOperation
        return str(amount.quantize(Decimal("0.0001")))
    except (InvalidOperation, ValueError) as error:
        raise ProviderResponseError("Invalid price amount.") from error


def valid_uuid(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    try:
        return str(UUID(value))
    except ValueError:
        return None


def product_id(value: Any) -> int | None:
    if isinstance(value, bool) or not re.fullmatch(r"[1-9]\d{0,9}", str(value)):
        return None
    return int(value)


class IdentifierIndex:
    """Disk-backed, explicit identifier crosswalk; never infer identity from card names."""

    def __init__(self, path: Path) -> None:
        self.db = sqlite3.connect(path)
        self.db.executescript("""
          CREATE TABLE identities (uuid TEXT PRIMARY KEY, printing_id TEXT NOT NULL);
          CREATE TABLE products (product_id INTEGER, subtype TEXT, printing_id TEXT, finish TEXT,
            PRIMARY KEY(product_id, subtype, printing_id, finish));
        """)

    def close(self) -> None:
        self.db.close()

    def build(self, path: Path) -> None:
        count = 0
        for key, card in file_records(path):
            ids = card.get("identifiers")
            if not isinstance(ids, dict):
                continue
            printing = valid_uuid(ids.get("scryfallId"))
            if not printing:
                continue
            self.db.execute("INSERT INTO identities VALUES (?, ?)", (key, printing))
            count += 1
            finishes = {FINISHES[f] for f in card.get("finishes", []) if f in FINISHES}
            base = product_id(ids.get("tcgplayerProductId"))
            etched = product_id(ids.get("tcgplayerEtchedProductId"))
            alternative = product_id(ids.get("tcgplayerAlternativeFoilProductId"))
            for item, subtype, finish in [
                (base, "Normal", "nonfoil"),
                (base if base != etched else None, "Foil", "foil"),
                (base, "Etched", "etched"),
                (etched, "Foil", "etched"),
                (etched, "Etched", "etched"),
                (alternative, "Foil", "foil"),
            ]:
                if item and finish in finishes:
                    self.db.execute(
                        "INSERT OR IGNORE INTO products VALUES (?, ?, ?, ?)",
                        (item, subtype, printing, finish),
                    )
        self.db.commit()
        if not count:
            raise ProviderResponseError("MTGJSON contains no usable Scryfall identifiers.")

    def printing(self, key: str) -> str | None:
        row = self.db.execute("SELECT printing_id FROM identities WHERE uuid=?", (key,)).fetchone()
        return str(row[0]) if row else None

    def products(self, product: int, subtype: str) -> list[tuple[str, str]]:
        return [
            (str(r[0]), str(r[1]))
            for r in self.db.execute(
                "SELECT printing_id, finish FROM products WHERE product_id=? AND subtype=?",
                (product, subtype),
            )
        ]


def mtgjson_prices(
    path: Path, index: IdentifierIndex, *, as_of: date, history: bool
) -> Iterator[dict[str, Any]]:
    start = as_of - timedelta(days=89) if history else as_of
    for key, data in file_records(path):
        printing = index.printing(key)
        if not printing:
            continue
        for medium in ("paper", "mtgo"):
            markets = data.get(medium, {})
            if not isinstance(markets, dict):
                raise ProviderResponseError("Invalid MTGJSON price format.")
            for market, prices in markets.items():
                if not re.fullmatch(r"[a-z][a-z0-9_]{1,39}", market) or not isinstance(
                    prices, dict
                ):
                    raise ProviderResponseError("Invalid MTGJSON marketplace.")
                currency = prices.get("currency")
                if not isinstance(currency, str) or not re.fullmatch(r"[A-Z]{3}", currency):
                    raise ProviderResponseError("Invalid MTGJSON currency.")
                for kind in ("retail", "buylist"):
                    variants = prices.get(kind, {})
                    if not isinstance(variants, dict):
                        raise ProviderResponseError("Invalid MTGJSON price list.")
                    for finish, points in variants.items():
                        if finish not in FINISHES or not isinstance(points, dict):
                            raise ProviderResponseError("Unknown MTGJSON finish or price points.")
                        for day, raw_amount in points.items():
                            observed = parse_day(day)
                            if observed > as_of:
                                raise ProviderResponseError(
                                    "Price date exceeds its MTGJSON generation."
                                )
                            if observed < start:
                                continue
                            amount = money(raw_amount)
                            if amount is not None:
                                yield {
                                    "printing_id": printing,
                                    "market": market,
                                    "price_kind": kind,
                                    "currency": currency,
                                    "finish": FINISHES[finish],
                                    "amount": amount,
                                    "observed_at": f"{day}T00:00:00Z",
                                    "date_only": True,
                                }


def results(payload: dict[str, Any]) -> list[dict[str, Any]]:
    rows = payload.get("results")
    if (
        payload.get("success") is not True
        or payload.get("errors") not in (None, [])
        or not isinstance(rows, list)
    ):
        raise ProviderResponseError("TCGCSV returned an unsuccessful or malformed response.")
    if not all(isinstance(row, dict) for row in rows):
        raise ProviderResponseError("Invalid TCGCSV result record.")
    return rows


def tcgcsv_prices(
    rows: list[dict[str, Any]], index: IdentifierIndex, observed: str
) -> Iterator[dict[str, Any]]:
    for row in rows:
        product = product_id(row.get("productId"))
        subtype = row.get("subTypeName")
        if not product or not isinstance(subtype, str):
            raise ProviderResponseError("Invalid TCGCSV product identity.")
        for printing, finish in index.products(product, subtype):
            for field, kind in PRICE_FIELDS.items():
                amount = money(row.get(field))
                if amount is not None:
                    yield {
                        "printing_id": printing,
                        "market": "tcgplayer",
                        "price_kind": kind,
                        "currency": "USD",
                        "finish": finish,
                        "amount": amount,
                        "observed_at": observed,
                        "date_only": False,
                    }


def parse_build_timestamp(value: str) -> str:
    try:
        parsed = datetime.fromisoformat(value)
        if parsed.tzinfo is None or parsed > datetime.now(UTC):
            raise ValueError
    except ValueError as error:
        raise ProviderResponseError("Invalid TCGCSV build timestamp.") from error
    return parsed.astimezone(UTC).isoformat()


def run_price_import(
    *,
    job: IntegrationJob,
    store: IntegrationQueueStore,
    provider: PricingProvider,
    config: WorkerConfig,
) -> None:
    store.begin_prices(job)
    is_tcgcsv = job.dataset == "tcgcsv_prices"
    file = "AllPrices" if job.dataset == "mtgjson_history" else "AllPricesToday"
    generation = None
    prices_sha = None
    if is_tcgcsv:
        observed = parse_build_timestamp(provider.text(f"{TCGCSV_BASE}/last-updated.txt"))
        source_key = observed
    else:
        meta = provider.json(f"{MTGJSON_BASE}/Meta.json")
        generation = parse_day(meta.get("meta", {}).get("date"))
        prices_sha = provider.checksum(file)
        source_key = f"{generation}:{prices_sha}:details-v2"
    if not store.prepare_prices(job, source_key):
        return
    identifiers_sha = provider.checksum("AllIdentifiers")
    identifiers = provider.download(
        f"{MTGJSON_BASE}/AllIdentifiers.json.gz", key=identifiers_sha, checksum=identifiers_sha
    )
    with tempfile.TemporaryDirectory(prefix="talence-price-identifiers-") as temporary:
        index = IdentifierIndex(Path(temporary) / "identifiers.sqlite")
        try:
            index.build(identifiers.path)
            batch: list[dict[str, Any]] = []
            total = 0

            def stage(rows: Iterator[dict[str, Any]]) -> None:
                nonlocal total
                for row in rows:
                    total += 1
                    if total > MAX_PRICE_POINTS:
                        raise ProviderResponseError("Price import observation bound exceeded.")
                    batch.append(row)
                    if len(batch) >= min(config.batch_size, 4000):
                        store.stage_prices(job, batch)
                        batch.clear()

            if is_tcgcsv:
                groups = results(provider.json(f"{TCGCSV_BASE}/tcgplayer/1/groups", key=source_key))
                ids = [product_id(group.get("groupId")) for group in groups]
                if not ids or len(ids) > 2000 or None in ids or len(set(ids)) != len(ids):
                    raise ProviderResponseError("Invalid TCGCSV Magic group list.")
                for group_id in ids:
                    payload = provider.json(
                        f"{TCGCSV_BASE}/tcgplayer/1/{group_id}/prices", key=source_key
                    )
                    stage(tcgcsv_prices(results(payload), index, observed))
                if (
                    parse_build_timestamp(provider.text(f"{TCGCSV_BASE}/last-updated.txt"))
                    != source_key
                ):
                    raise ProviderResponseError(
                        "TCGCSV changed during the import; retry the new build."
                    )
            else:
                prices = provider.download(
                    f"{MTGJSON_BASE}/{file}.json.gz", key=prices_sha, checksum=prices_sha
                )
                if (
                    metadata_date(prices.path) != generation
                    or metadata_date(identifiers.path) != generation
                ):
                    raise ProviderResponseError(
                        "MTGJSON prices and identifiers have different generations."
                    )
                assert generation is not None
                from talence_catalog.card_details import printed_details

                detail_batch: list[dict[str, Any]] = []
                for detail in printed_details(identifiers.path, generation):
                    detail_batch.append(detail)
                    if len(detail_batch) >= 200:
                        store.stage_card_details(job, detail_batch)
                        detail_batch.clear()
                if detail_batch:
                    store.stage_card_details(job, detail_batch)
                stage(
                    mtgjson_prices(
                        prices.path,
                        index,
                        as_of=generation,
                        history=job.dataset == "mtgjson_history",
                    )
                )
                # Detect a publisher rollout while either artifact was being downloaded.
                if (
                    provider.checksum(file) != prices_sha
                    or provider.checksum("AllIdentifiers") != identifiers_sha
                ):
                    raise ProviderResponseError(
                        "MTGJSON changed during the import; retry the new build."
                    )
            if batch:
                store.stage_prices(job, batch)
            if not total:
                raise ProviderResponseError("Pricing source contains no mapped observations.")
            store.finish_prices(job)
        finally:
            index.close()
