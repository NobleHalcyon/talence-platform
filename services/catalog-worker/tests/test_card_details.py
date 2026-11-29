import gzip
import json
from datetime import date

import pytest

from talence_catalog.card_details import printed_details
from talence_catalog.provider.scryfall import ProviderResponseError

ENGLISH = "72000000-0000-4000-8000-000000000101"
JAPANESE = "72000000-0000-4000-8000-000000000102"
VARIANT = "74000000-0000-4000-8000-000000000101"
ART = "74000000-0000-4000-8000-000000000201"


def artifact(tmp_path, cards):
    path = tmp_path / "identifiers.json.gz"
    path.write_bytes(gzip.compress(json.dumps({"data": cards}).encode()))
    return path


def test_original_wording_is_distinct_from_oracle_and_foreign_data_uses_exact_ids(tmp_path):
    path = artifact(
        tmp_path,
        {
            "uuid": {
                "identifiers": {"scryfallId": ENGLISH},
                "name": "Card",
                "manaCost": "{1}{U}",
                "manaValue": 2,
                "originalType": "Summon Wizard",
                "originalText": "Original wording.",
                "text": "Current Oracle wording.",
                "type": "Creature — Human Wizard",
                "rulings": [{"date": "2026-07-01", "text": "A ruling."}],
                "foreignData": [
                    {
                        "name": "Exact translation",
                        "text": "Translated wording.",
                        "type": "Translated type",
                        "identifiers": {"scryfallId": JAPANESE},
                    },
                    {"name": "Unmapped translation", "text": "Never matched by name."},
                ],
            }
        },
    )
    rows = list(printed_details(path, date(2026, 7, 2)))
    assert len(rows) == 2
    assert rows[0]["rules_text"] == "Original wording."
    assert rows[0]["type_line"] == "Summon Wizard"
    assert rows[0]["mana_value"] == "2"
    assert rows[0]["rulings"] == [{"date": "2026-07-01", "text": "A ruling."}]
    assert rows[1]["printing_id"] == JAPANESE
    assert rows[1]["name"] == "Exact translation"
    assert rows[1]["rules_text"] == "Translated wording."


def test_missing_printed_wording_is_never_filled_with_oracle_text(tmp_path):
    card = {
        "identifiers": {"scryfallId": ENGLISH},
        "name": "Card",
        "text": "Oracle text",
        "type": "Creature",
    }
    assert list(printed_details(artifact(tmp_path, {"a": card}), date(2026, 7, 2))) == []
    card["rulings"] = [{"date": "2026-07-01", "text": "A ruling."}]
    row = next(printed_details(artifact(tmp_path, {"a": card}), date(2026, 7, 2)))
    assert row["rules_text"] is None and row["type_line"] is None


def test_finish_variants_keep_explicit_relationships_art_and_treatments(tmp_path):
    card = {
        "identifiers": {"scryfallId": ENGLISH, "scryfallIllustrationId": ART},
        "name": "A Real Handful",
        "promoTypes": ["boosterfun", "galaxyfoil"],
        "variations": [VARIANT],
        "text": "Updated Oracle wording.",
    }
    row = next(printed_details(artifact(tmp_path, {ENGLISH: card}), date(2026, 7, 2)))
    assert row["mtgjson_id"] == ENGLISH
    assert row["illustration_id"] == ART
    assert row["variation_ids"] == [VARIANT]
    assert row["promo_types"] == ["boosterfun", "galaxyfoil"]
    assert row["rules_text"] is None


@pytest.mark.parametrize(
    "changes",
    [
        {"variations": ["not-a-uuid"]},
        {"promoTypes": [3]},
        {"promoTypes": ["x" * 81]},
        {"variations": "bad"},
    ],
)
def test_invalid_variation_metadata_is_rejected(tmp_path, changes):
    card = {"identifiers": {"scryfallId": ENGLISH}, "name": "Card", **changes}
    with pytest.raises(ProviderResponseError):
        list(printed_details(artifact(tmp_path, {ENGLISH: card}), date(2026, 7, 2)))


def test_multiface_identity_and_face_mana_value_are_retained(tmp_path):
    path = artifact(
        tmp_path,
        {
            "back": {
                "identifiers": {"scryfallId": ENGLISH},
                "name": "Front // Back",
                "faceName": "Back",
                "side": "b",
                "manaValue": 3,
                "faceManaValue": 0,
                "originalText": "Back wording.",
            }
        },
    )
    row = next(printed_details(path, date(2026, 7, 2)))
    assert row["face_index"] == 1 and row["name"] == "Back"
    assert row["mana_value"] == "0"


def test_five_part_split_card_maps_its_fifth_face(tmp_path):
    path = artifact(
        tmp_path,
        {
            "fifth": {
                "identifiers": {"scryfallId": ENGLISH},
                "name": "Who // What // When // Where // Why",
                "faceName": "Why",
                "side": "e",
                "originalText": "Provider's original wording.",
            }
        },
    )
    row = next(printed_details(path, date(2026, 7, 2)))
    assert row["face_index"] == 4 and row["name"] == "Why"


@pytest.mark.parametrize(
    "changes",
    [
        {"rulings": "bad"},
        {"rulings": [{"date": "invalid", "text": "A ruling"}]},
        {"rulings": [{"date": "2026-07-01", "text": None}]},
        {"side": "unknown"},
    ],
)
def test_invalid_metadata_aborts_the_import(tmp_path, changes):
    card = {"identifiers": {"scryfallId": ENGLISH}, "name": "Card", **changes}
    with pytest.raises(ProviderResponseError):
        list(printed_details(artifact(tmp_path, {"a": card}), date(2026, 7, 2)))
