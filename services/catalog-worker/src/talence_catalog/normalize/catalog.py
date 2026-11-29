from __future__ import annotations

import gzip
import json
import zlib
from collections.abc import Iterator, Mapping, Sequence
from pathlib import Path
from typing import Any, cast

import ijson  # type: ignore[import-untyped]

from talence_catalog.models import (
    CatalogSet,
    CatalogSourceFormat,
    ExternalIdentifier,
    Face,
    Legality,
    NormalizedBatch,
    NormalizedCard,
    NormalizedCatalog,
    OracleCard,
    PriceObservation,
    Printing,
)
from talence_catalog.normalize.card import NormalizationError, normalize_card
from talence_catalog.normalize.sets import normalize_sets

LEGALITY_PRECEDENCE = {
    "not_legal": 0,
    "legal": 1,
    "restricted": 2,
    "banned": 3,
}


def iter_card_objects(
    source_path: Path,
    *,
    source_format: CatalogSourceFormat = "json_array",
) -> Iterator[dict[str, Any]]:
    """Iterate a supported Scryfall bulk source without materializing it."""

    if source_format == "json_array":
        yield from _iter_json_array_card_objects(source_path)
        return
    if source_format == "jsonl_gzip":
        yield from _iter_gzip_json_lines_card_objects(source_path)
        return
    raise ValueError(f"Unsupported catalog source format: {source_format}.")


def _iter_json_array_card_objects(source_path: Path) -> Iterator[dict[str, Any]]:
    """Iterate a top-level Scryfall card array without materializing the file."""

    with source_path.open("rb") as source:
        for item in ijson.items(source, "item"):
            if not isinstance(item, dict):
                raise NormalizationError("Every bulk catalog item must be an object.")
            yield cast(dict[str, Any], item)


def _iter_gzip_json_lines_card_objects(source_path: Path) -> Iterator[dict[str, Any]]:
    """Stream a gzip-compressed Scryfall JSON Lines source one object at a time."""

    try:
        with gzip.open(source_path, "rt", encoding="utf-8", newline="") as source:
            for line_number, line in enumerate(source, start=1):
                try:
                    item = json.loads(line)
                except json.JSONDecodeError as error:
                    raise NormalizationError(
                        f"Bulk JSON Lines item {line_number} is not valid JSON."
                    ) from error
                if not isinstance(item, dict):
                    raise NormalizationError(
                        f"Bulk JSON Lines item {line_number} must be an object."
                    )
                yield cast(dict[str, Any], item)
    except NormalizationError:
        raise
    except (EOFError, UnicodeError, gzip.BadGzipFile, zlib.error) as error:
        raise NormalizationError("Bulk JSON Lines gzip stream is invalid.") from error


def iter_set_objects(source_path: Path) -> Iterator[dict[str, Any]]:
    """Iterate a top-level Scryfall set array without materializing JSON text."""

    with source_path.open("rb") as source:
        for item in ijson.items(source, "item"):
            if not isinstance(item, dict):
                raise NormalizationError("Every set metadata item must be an object.")
            yield cast(dict[str, Any], item)


def normalize_set_file(source_path: Path) -> tuple[CatalogSet, ...]:
    return normalize_sets(iter_set_objects(source_path))


def iter_set_batches(
    catalog_sets: Sequence[CatalogSet],
    *,
    batch_size: int,
) -> Iterator[NormalizedBatch]:
    if batch_size <= 0:
        raise ValueError("batch_size must be greater than zero.")
    for offset in range(0, len(catalog_sets), batch_size):
        yield NormalizedBatch(sets=tuple(catalog_sets[offset : offset + batch_size]))


def iter_normalized_card_batches(
    source_path: Path,
    *,
    catalog_sets: Mapping[str, CatalogSet],
    observed_at: str,
    ingested_at: str,
    stale_after: str | None,
    batch_size: int,
    source_format: CatalogSourceFormat = "json_array",
) -> Iterator[NormalizedBatch]:
    """Stream cards and emit bounded, internally deduplicated staging batches."""

    if batch_size <= 0:
        raise ValueError("batch_size must be greater than zero.")

    pending: list[NormalizedCard] = []
    streamed_oracle_cards: dict[str, OracleCard] = {}
    streamed_legalities: dict[tuple[str, str], Legality] = {}
    streamed_external_ids: dict[tuple[str, str, str], ExternalIdentifier] = {}
    for raw_card in iter_card_objects(source_path, source_format=source_format):
        raw_set_id = raw_card.get("set_id")
        authoritative_set = catalog_sets.get(raw_set_id) if isinstance(raw_set_id, str) else None
        if authoritative_set is None:
            raise NormalizationError(
                f"Card references a set absent from authoritative metadata: {raw_set_id}."
            )
        pending.append(
            normalize_card(
                raw_card,
                observed_at=observed_at,
                ingested_at=ingested_at,
                stale_after=stale_after,
                catalog_set=authoritative_set,
            )
        )
        if len(pending) == batch_size:
            yield _filter_streamed_identity_replays(
                _build_batch(pending),
                oracle_cards=streamed_oracle_cards,
                legalities=streamed_legalities,
                external_ids=streamed_external_ids,
            )
            pending.clear()

    if pending:
        yield _filter_streamed_identity_replays(
            _build_batch(pending),
            oracle_cards=streamed_oracle_cards,
            legalities=streamed_legalities,
            external_ids=streamed_external_ids,
        )


def normalize_catalog_file(
    source_path: Path,
    *,
    observed_at: str,
    ingested_at: str,
    sets_path: Path | None = None,
    stale_after: str | None = None,
    source_format: CatalogSourceFormat = "json_array",
) -> NormalizedCatalog:
    authoritative_sets = (
        {catalog_set.set_id: catalog_set for catalog_set in normalize_set_file(sets_path)}
        if sets_path is not None
        else {}
    )
    sets: dict[str, CatalogSet] = dict(authoritative_sets)
    oracle_cards: dict[str, OracleCard] = {}
    printings: dict[str, Printing] = {}
    faces: dict[tuple[str, int], Face] = {}
    legalities: dict[tuple[str, str], Legality] = {}
    external_ids: dict[tuple[str, str, str], ExternalIdentifier] = {}
    prices: dict[tuple[str, str, str, str], PriceObservation] = {}
    cards_seen = 0

    for raw_card in iter_card_objects(source_path, source_format=source_format):
        raw_set_id = raw_card.get("set_id")
        catalog_set = (
            authoritative_sets.get(raw_set_id)
            if isinstance(raw_set_id, str) and authoritative_sets
            else None
        )
        if authoritative_sets and catalog_set is None:
            raise NormalizationError(
                f"Card references a set absent from authoritative metadata: {raw_set_id}."
            )
        normalized = normalize_card(
            raw_card,
            observed_at=observed_at,
            ingested_at=ingested_at,
            stale_after=stale_after,
            catalog_set=catalog_set,
        )
        cards_seen += 1
        _store_consistent(
            sets,
            normalized.catalog_set.set_id,
            normalized.catalog_set,
            "set",
        )
        if normalized.oracle_card is not None:
            _store_consistent(
                oracle_cards,
                normalized.oracle_card.oracle_card_id,
                normalized.oracle_card,
                "oracle card",
            )
        _store_consistent(
            printings,
            normalized.printing.printing_id,
            normalized.printing,
            "printing",
        )
        for face in normalized.faces:
            _store_consistent(
                faces,
                (face.printing_id, face.face_index),
                face,
                "face",
            )
        for legality in normalized.legalities:
            _store_legality(legalities, legality)
        for identifier in normalized.external_ids:
            _store_consistent(
                external_ids,
                (
                    identifier.provider,
                    identifier.identifier_type,
                    identifier.identifier_value,
                ),
                identifier,
                "external identifier",
            )
        for price in normalized.prices:
            _store_consistent(
                prices,
                (
                    price.printing_id,
                    price.provider,
                    price.currency,
                    price.finish,
                ),
                price,
                "price",
            )

    if cards_seen == 0:
        raise NormalizationError("Bulk catalog must contain at least one card.")

    return NormalizedCatalog(
        cards_seen=cards_seen,
        sets=tuple(sets[key] for key in sorted(sets)),
        oracle_cards=tuple(oracle_cards[key] for key in sorted(oracle_cards)),
        printings=tuple(printings[key] for key in sorted(printings)),
        faces=tuple(faces[key] for key in sorted(faces)),
        legalities=tuple(legalities[key] for key in sorted(legalities)),
        external_ids=tuple(external_ids[key] for key in sorted(external_ids)),
        prices=tuple(prices[key] for key in sorted(prices)),
    )


def _build_batch(cards: Sequence[NormalizedCard]) -> NormalizedBatch:
    oracle_cards: dict[str, OracleCard] = {}
    printings: dict[str, Printing] = {}
    faces: dict[tuple[str, int], Face] = {}
    legalities: dict[tuple[str, str], Legality] = {}
    external_ids: dict[tuple[str, str, str], ExternalIdentifier] = {}
    prices: dict[tuple[str, str, str, str], PriceObservation] = {}

    for normalized in cards:
        if normalized.oracle_card is not None:
            _store_consistent(
                oracle_cards,
                normalized.oracle_card.oracle_card_id,
                normalized.oracle_card,
                "oracle card",
            )
        _store_consistent(
            printings,
            normalized.printing.printing_id,
            normalized.printing,
            "printing",
        )
        for face in normalized.faces:
            _store_consistent(faces, (face.printing_id, face.face_index), face, "face")
        for legality in normalized.legalities:
            _store_legality(legalities, legality)
        for identifier in normalized.external_ids:
            _store_consistent(
                external_ids,
                (
                    identifier.provider,
                    identifier.identifier_type,
                    identifier.identifier_value,
                ),
                identifier,
                "external identifier",
            )
        for price in normalized.prices:
            _store_consistent(
                prices,
                (price.printing_id, price.provider, price.currency, price.finish),
                price,
                "price",
            )

    return NormalizedBatch(
        cards_seen=len(cards),
        oracle_cards=tuple(oracle_cards[key] for key in sorted(oracle_cards)),
        printings=tuple(printings[key] for key in sorted(printings)),
        faces=tuple(faces[key] for key in sorted(faces)),
        legalities=tuple(legalities[key] for key in sorted(legalities)),
        external_ids=tuple(external_ids[key] for key in sorted(external_ids)),
        prices=tuple(prices[key] for key in sorted(prices)),
    )


def _filter_streamed_identity_replays(
    batch: NormalizedBatch,
    *,
    oracle_cards: dict[str, OracleCard],
    legalities: dict[tuple[str, str], Legality],
    external_ids: dict[tuple[str, str, str], ExternalIdentifier],
) -> NormalizedBatch:
    """Suppress stable cross-batch identity replays while retaining validation."""

    new_oracle_cards: list[OracleCard] = []
    for oracle_card in batch.oracle_cards:
        oracle_key = oracle_card.oracle_card_id
        existing_oracle = oracle_cards.get(oracle_key)
        if existing_oracle is None:
            oracle_cards[oracle_key] = oracle_card
            new_oracle_cards.append(oracle_card)
        elif existing_oracle != oracle_card:
            raise NormalizationError(f"Conflicting normalized oracle card identity: {oracle_key}.")

    changed_legalities: list[Legality] = []
    for legality in batch.legalities:
        legality_key = (legality.oracle_card_id, legality.format_code)
        existing_legality = legalities.get(legality_key)
        if existing_legality is None or (
            LEGALITY_PRECEDENCE[legality.legality] > LEGALITY_PRECEDENCE[existing_legality.legality]
        ):
            legalities[legality_key] = legality
            changed_legalities.append(legality)

    new_external_ids: list[ExternalIdentifier] = []
    for identifier in batch.external_ids:
        identifier_key = (
            identifier.provider,
            identifier.identifier_type,
            identifier.identifier_value,
        )
        existing_identifier = external_ids.get(identifier_key)
        if existing_identifier is None:
            external_ids[identifier_key] = identifier
            new_external_ids.append(identifier)
        elif existing_identifier != identifier:
            raise NormalizationError(
                "External identifier "
                f"{identifier.provider}/{identifier.identifier_type}/"
                f"{identifier.identifier_value} maps to multiple entities."
            )

    return NormalizedBatch(
        cards_seen=batch.cards_seen,
        sets=batch.sets,
        oracle_cards=tuple(new_oracle_cards),
        printings=batch.printings,
        faces=batch.faces,
        legalities=tuple(changed_legalities),
        external_ids=tuple(new_external_ids),
        prices=batch.prices,
    )


def _store_consistent[Key, Record](
    destination: dict[Key, Record],
    key: Key,
    value: Record,
    label: str,
) -> None:
    existing = destination.get(key)
    if existing is not None and existing != value:
        raise NormalizationError(f"Conflicting normalized {label} identity: {key}.")
    destination[key] = value


def _store_legality(
    destination: dict[tuple[str, str], Legality],
    value: Legality,
) -> None:
    """Merge printing observations into one deterministic Oracle-card legality."""

    key = (value.oracle_card_id, value.format_code)
    existing = destination.get(key)
    if existing is None or existing == value:
        destination[key] = value
        return
    if LEGALITY_PRECEDENCE[value.legality] > LEGALITY_PRECEDENCE[existing.legality]:
        destination[key] = value
