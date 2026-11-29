import gzip
import json
from decimal import Decimal
from pathlib import Path

import pytest

from talence_catalog.normalize import (
    NormalizationError,
    iter_card_objects,
    iter_normalized_card_batches,
    normalize_catalog_file,
    normalize_set_file,
    normalize_sets,
)
from talence_catalog.normalize.card import (
    normalize_card,
    normalize_numeric_stat,
    normalize_search_name,
    normalize_type_parts,
)

OBSERVED_AT = "2026-07-26T12:00:00Z"
INGESTED_AT = "2026-07-26T12:05:00Z"


@pytest.mark.parametrize(
    ("changes", "expected"),
    [
        ({"layout": "art_series", "set_type": "memorabilia"}, False),
        ({"layout": "front_card", "set_type": "memorabilia"}, False),
        ({"set_type": "funny", "legalities": {"vintage": "not_legal"}}, False),
        ({"set_type": "funny", "legalities": {}}, False),
        ({"set_type": "memorabilia", "set_name": "Celebration Cards"}, False),
        ({"set_type": "masters", "promo_types": ["playtest"]}, False),
        ({"set_type": "masters", "promo_types": ["boosterfun"]}, True),
        ({"set_type": "funny", "legalities": {"commander": "legal"}}, True),
        ({"set_type": "funny", "legalities": {"vintage": "restricted"}}, True),
        ({"border_color": "silver"}, False),
        ({"security_stamp": "acorn"}, False),
        # Legality alone is not a reason to hide a normal card, or an artist's playable promo.
        ({"set_type": "expansion", "legalities": {"modern": "banned"}}, True),
        ({"set_type": "promo", "set_name": "Secret Lair: Artist Series", "promo": True}, True),
    ],
)
def test_supplemental_browse_defaults(
    cards_fixture_path: Path, changes: dict[str, object], expected: bool
) -> None:
    raw = json.loads(cards_fixture_path.read_text(encoding="utf-8"))[0]
    raw.update(changes)
    card = normalize_card(raw, observed_at=OBSERVED_AT, ingested_at=INGESTED_AT)
    assert card.printing.default_browse is expected


def test_representative_fixture_normalizes_without_network(
    cards_fixture_path: Path,
    sets_fixture_path: Path,
) -> None:
    catalog = normalize_catalog_file(
        cards_fixture_path,
        observed_at=OBSERVED_AT,
        ingested_at=INGESTED_AT,
        sets_path=sets_fixture_path,
        stale_after="2026-07-28T00:00:00Z",
    )

    assert catalog.record_counts() == {
        "cards_seen": 4,
        "sets": 3,
        "oracle_cards": 2,
        "printings": 4,
        "faces": 5,
        "legalities": 6,
        "external_ids": 10,
        "prices": 7,
    }
    magic_2010 = next(catalog_set for catalog_set in catalog.sets if catalog_set.code == "m10")
    assert magic_2010.card_count == 249
    assert magic_2010.icon_svg_uri == "https://svgs.scryfall.io/sets/m10.svg"

    japanese = next(printing for printing in catalog.printings if printing.language == "ja")
    assert japanese.printed_name == "稲妻"

    transform_faces = [
        face for face in catalog.faces if face.printing_id == "b2c6aa39-2d2a-4d8e-a051-6eb9e7c58d78"
    ]
    assert [face.face_index for face in transform_faces] == [0, 1]
    assert [face.name for face in transform_faces] == [
        "Delver of Secrets",
        "Insectile Aberration",
    ]
    assert transform_faces[0].card_types == ("Creature",)
    assert transform_faces[0].subtypes == ("Human", "Wizard")
    assert transform_faces[0].power_numeric == Decimal("1")
    transform_printing = next(
        printing
        for printing in catalog.printings
        if printing.printing_id == transform_faces[0].printing_id
    )
    assert transform_printing.artists == ("Nils Hamm",)

    token = next(
        printing
        for printing in catalog.printings
        if printing.printing_id == "78b13296-28d0-4186-b0d8-65a3db74651e"
    )
    assert token.oracle_card_id is None
    assert token.color_identity == ("B", "R")
    assert token.default_browse is False
    assert all(price.printing_id != token.printing_id for price in catalog.prices)

    foil_bolt = next(
        price
        for price in catalog.prices
        if price.printing_id == "e6a1f7d6-5f5b-4f1e-8cc3-8bf2962a8ac7" and price.finish == "foil"
    )
    assert foil_bolt.amount == Decimal("4.00")
    assert foil_bolt.observed_at == OBSERVED_AT
    assert foil_bolt.stale_after == "2026-07-28T00:00:00Z"
    assert {identifier.provider for identifier in catalog.external_ids} == {
        "mtgo",
        "scryfall",
    }


def test_search_normalization_matches_database_unicode_and_punctuation_rules() -> None:
    assert normalize_search_name("Æther_Gust — Test!") == "æther gust test"
    assert normalize_search_name("_____") == "symbol5f5f5f5f5f"
    assert normalize_search_name("______") == "symbol5f5f5f5f5f5f"


def test_etched_only_set_clears_conflicting_coarse_finish_flags() -> None:
    (catalog_set,) = normalize_sets(
        (
            {
                "id": "a6126dce-9dfb-4478-ae9d-c02d992a8219",
                "code": "oafc",
                "name": "Forgotten Realms Commander Display Commanders",
                "set_type": "memorabilia",
                "card_count": 4,
                "digital": False,
                "foil_only": True,
                "nonfoil_only": True,
            },
        )
    )

    assert catalog_set.foil_only is False
    assert catalog_set.nonfoil_only is False


def test_type_and_variable_stat_normalization_is_deterministic() -> None:
    assert normalize_type_parts(
        "Legendary Snow Creature — Human Wizard // Artifact Creature — Golem"
    ) == (
        ("Legendary", "Snow"),
        ("Artifact", "Creature"),
        ("Golem", "Human", "Wizard"),
    )
    assert normalize_numeric_stat("-1.5") == Decimal("-1.5")
    assert normalize_numeric_stat("*") is None
    assert normalize_numeric_stat("1+*") is None
    assert normalize_numeric_stat("X") is None


def test_conflicting_oracle_identity_is_rejected(
    cards_fixture_path: Path,
    sets_fixture_path: Path,
    tmp_path: Path,
) -> None:
    cards = json.loads(cards_fixture_path.read_text(encoding="utf-8"))
    cards[1]["name"] = "Conflicting Canonical Name"
    conflicting = tmp_path / "conflicting.json"
    conflicting.write_text(json.dumps(cards), encoding="utf-8")

    with pytest.raises(NormalizationError, match="Conflicting normalized oracle card"):
        normalize_catalog_file(
            conflicting,
            observed_at=OBSERVED_AT,
            ingested_at=INGESTED_AT,
            sets_path=sets_fixture_path,
        )


@pytest.mark.parametrize("batch_size", [1, 2])
@pytest.mark.parametrize("reverse", [False, True])
def test_keyword_order_and_duplicates_do_not_change_oracle_identity(
    cards_fixture_path: Path,
    sets_fixture_path: Path,
    tmp_path: Path,
    batch_size: int,
    reverse: bool,
) -> None:
    cards = json.loads(cards_fixture_path.read_text(encoding="utf-8"))
    oracle_id = cards[0]["oracle_id"]
    cards[0]["keywords"] = ["Surveil", "Menace", "Surveil"]
    cards[1]["keywords"] = ["Menace", "Surveil"]
    if reverse:
        cards.reverse()
    source = tmp_path / "keyword-order.json"
    source.write_text(json.dumps(cards), encoding="utf-8")

    catalog = normalize_catalog_file(
        source,
        observed_at=OBSERVED_AT,
        ingested_at=INGESTED_AT,
        sets_path=sets_fixture_path,
    )
    oracle_card = next(card for card in catalog.oracle_cards if card.oracle_card_id == oracle_id)
    assert oracle_card.keywords == ("Menace", "Surveil")

    batches = list(
        iter_normalized_card_batches(
            source,
            catalog_sets={item.set_id: item for item in normalize_set_file(sets_fixture_path)},
            observed_at=OBSERVED_AT,
            ingested_at=INGESTED_AT,
            stale_after=None,
            batch_size=batch_size,
        )
    )
    assert sum(batch.cards_seen for batch in batches) == len(cards)
    assert [
        card for batch in batches for card in batch.oracle_cards if card.oracle_card_id == oracle_id
    ] == [oracle_card]


@pytest.mark.parametrize("batch_size", [1, 2])
def test_different_oracle_keyword_membership_is_still_rejected(
    cards_fixture_path: Path,
    sets_fixture_path: Path,
    tmp_path: Path,
    batch_size: int,
) -> None:
    cards = json.loads(cards_fixture_path.read_text(encoding="utf-8"))
    cards[0]["keywords"] = ["Menace"]
    cards[1]["keywords"] = ["Menace", "Surveil"]
    source = tmp_path / "keyword-conflict.json"
    source.write_text(json.dumps(cards), encoding="utf-8")

    with pytest.raises(NormalizationError, match="Conflicting normalized oracle card"):
        normalize_catalog_file(
            source,
            observed_at=OBSERVED_AT,
            ingested_at=INGESTED_AT,
            sets_path=sets_fixture_path,
        )
    with pytest.raises(NormalizationError, match="Conflicting normalized oracle card"):
        list(
            iter_normalized_card_batches(
                source,
                catalog_sets={item.set_id: item for item in normalize_set_file(sets_fixture_path)},
                observed_at=OBSERVED_AT,
                ingested_at=INGESTED_AT,
                stale_after=None,
                batch_size=batch_size,
            )
        )


@pytest.mark.parametrize("reverse", [False, True])
def test_not_legal_printing_fallback_yields_to_substantive_oracle_legality(
    cards_fixture_path: Path,
    sets_fixture_path: Path,
    tmp_path: Path,
    reverse: bool,
) -> None:
    cards = json.loads(cards_fixture_path.read_text(encoding="utf-8"))
    oracle_id = cards[0]["oracle_id"]
    cards[0]["legalities"]["modern"] = "legal"
    if reverse:
        cards.reverse()
    source = tmp_path / f"legality-fallback-{reverse}.json"
    source.write_text(json.dumps(cards), encoding="utf-8")

    catalog = normalize_catalog_file(
        source,
        observed_at=OBSERVED_AT,
        ingested_at=INGESTED_AT,
        sets_path=sets_fixture_path,
    )

    modern = next(
        legality
        for legality in catalog.legalities
        if legality.oracle_card_id == oracle_id and legality.format_code == "modern"
    )
    assert modern.legality == "legal"


@pytest.mark.parametrize("reverse", [False, True])
def test_more_restrictive_oracle_legality_wins_independent_of_order(
    cards_fixture_path: Path,
    sets_fixture_path: Path,
    tmp_path: Path,
    reverse: bool,
) -> None:
    cards = json.loads(cards_fixture_path.read_text(encoding="utf-8"))
    cards[1]["legalities"]["commander"] = "banned"
    if reverse:
        cards.reverse()
    source = tmp_path / f"legality-precedence-{reverse}.json"
    source.write_text(json.dumps(cards), encoding="utf-8")

    catalog = normalize_catalog_file(
        source,
        observed_at=OBSERVED_AT,
        ingested_at=INGESTED_AT,
        sets_path=sets_fixture_path,
    )

    commander = next(
        legality
        for legality in catalog.legalities
        if legality.format_code == "commander" and legality.legality == "banned"
    )
    assert commander.oracle_card_id == "4457d7c0-f97e-4cac-93f6-0447f3a0b1f9"


def test_empty_bulk_source_is_rejected(tmp_path: Path) -> None:
    empty = tmp_path / "empty.json"
    empty.write_text("[]", encoding="utf-8")

    with pytest.raises(NormalizationError, match="at least one card"):
        normalize_catalog_file(
            empty,
            observed_at=OBSERVED_AT,
            ingested_at=INGESTED_AT,
        )


def test_arena_only_empty_finish_uses_virtual_nonfoil_finish(
    cards_fixture_path: Path,
    sets_fixture_path: Path,
    tmp_path: Path,
) -> None:
    cards = json.loads(cards_fixture_path.read_text(encoding="utf-8"))
    cards[0]["digital"] = True
    cards[0]["games"] = ["arena"]
    cards[0]["finishes"] = []
    cards[0]["foil"] = False
    cards[0]["nonfoil"] = False
    cards[0]["prices"] = {key: None for key in cards[0]["prices"]}
    source = tmp_path / "arena-empty-finish.json"
    source.write_text(json.dumps(cards), encoding="utf-8")

    catalog = normalize_catalog_file(
        source,
        observed_at=OBSERVED_AT,
        ingested_at=INGESTED_AT,
        sets_path=sets_fixture_path,
    )
    printing = next(item for item in catalog.printings if item.printing_id == cards[0]["id"])

    assert printing.finishes == ("nonfoil",)
    assert printing.default_browse is False


def test_empty_finish_on_non_arena_record_is_rejected(
    cards_fixture_path: Path,
    sets_fixture_path: Path,
    tmp_path: Path,
) -> None:
    cards = json.loads(cards_fixture_path.read_text(encoding="utf-8"))
    cards[0]["finishes"] = []
    source = tmp_path / "paper-empty-finish.json"
    source.write_text(json.dumps(cards), encoding="utf-8")

    with pytest.raises(NormalizationError, match="at least one finish"):
        normalize_catalog_file(
            source,
            observed_at=OBSERVED_AT,
            ingested_at=INGESTED_AT,
            sets_path=sets_fixture_path,
        )


def test_price_is_omitted_when_its_finish_is_not_available(
    cards_fixture_path: Path,
    sets_fixture_path: Path,
    tmp_path: Path,
) -> None:
    cards = json.loads(cards_fixture_path.read_text(encoding="utf-8"))
    cards[0]["finishes"] = ["foil"]
    cards[0]["prices"]["tix"] = "0.05"
    source = tmp_path / "finish-mismatched-price.json"
    source.write_text(json.dumps(cards), encoding="utf-8")

    catalog = normalize_catalog_file(
        source,
        observed_at=OBSERVED_AT,
        ingested_at=INGESTED_AT,
        sets_path=sets_fixture_path,
    )

    printing_prices = [price for price in catalog.prices if price.printing_id == cards[0]["id"]]
    assert printing_prices
    assert all(price.finish == "foil" for price in printing_prices)
    assert all(price.currency != "TIX" for price in printing_prices)


def test_gzip_json_lines_source_normalizes_in_streaming_mode(
    cards_fixture_path: Path,
    sets_fixture_path: Path,
    tmp_path: Path,
) -> None:
    cards = json.loads(cards_fixture_path.read_text(encoding="utf-8"))
    json_lines = (
        "\n".join(json.dumps(card, ensure_ascii=False, separators=(",", ":")) for card in cards)
        + "\n"
    ).encode("utf-8")
    source = tmp_path / "all_cards.jsonl.gz"
    source.write_bytes(gzip.compress(json_lines, mtime=0))

    catalog = normalize_catalog_file(
        source,
        observed_at=OBSERVED_AT,
        ingested_at=INGESTED_AT,
        sets_path=sets_fixture_path,
        source_format="jsonl_gzip",
    )

    assert catalog.cards_seen == 4
    assert len(catalog.printings) == 4
    assert len(catalog.prices) == 7


def test_streaming_batches_suppress_stable_cross_batch_identity_replays(
    cards_fixture_path: Path,
    sets_fixture_path: Path,
) -> None:
    catalog_sets = {
        catalog_set.set_id: catalog_set for catalog_set in normalize_set_file(sets_fixture_path)
    }

    batches = list(
        iter_normalized_card_batches(
            cards_fixture_path,
            catalog_sets=catalog_sets,
            observed_at=OBSERVED_AT,
            ingested_at=INGESTED_AT,
            stale_after=None,
            batch_size=1,
        )
    )

    assert sum(batch.cards_seen for batch in batches) == 4
    assert sum(len(batch.oracle_cards) for batch in batches) == 2
    assert sum(len(batch.legalities) for batch in batches) == 6
    assert sum(len(batch.external_ids) for batch in batches) == 10
    assert sum(len(batch.printings) for batch in batches) == 4


def test_truncated_gzip_json_lines_source_is_rejected(tmp_path: Path) -> None:
    source = tmp_path / "truncated.jsonl.gz"
    source.write_bytes(gzip.compress(b'{"object":"card"}\n', mtime=0)[:-8])

    with pytest.raises(NormalizationError, match="gzip stream is invalid"):
        list(iter_card_objects(source, source_format="jsonl_gzip"))
