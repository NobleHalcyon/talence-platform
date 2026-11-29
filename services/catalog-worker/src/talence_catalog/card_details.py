from __future__ import annotations

from collections.abc import Iterator
from datetime import date
from pathlib import Path
from typing import Any

from talence_catalog.price_importer import file_records, parse_day, valid_uuid
from talence_catalog.provider.scryfall import ProviderResponseError


def printed_details(path: Path, observed: date) -> Iterator[dict[str, Any]]:
    """Use explicit printed wording only; MTGJSON `text` is current Oracle wording."""
    for key, card in file_records(path):
        printing = valid_uuid(card.get("identifiers", {}).get("scryfallId"))
        if not printing:
            continue
        side = card.get("side", "a")
        if not isinstance(side, str) or len(side) != 1 or not "a" <= side <= "p":
            raise ProviderResponseError("Unsupported MTGJSON card face.")
        face = ord(side) - ord("a")
        rulings = card.get("rulings", [])
        if not isinstance(rulings, list) or len(rulings) > 512:
            raise ProviderResponseError("Invalid MTGJSON rulings.")
        for ruling in rulings:
            if not isinstance(ruling, dict) or not isinstance(ruling.get("text"), str):
                raise ProviderResponseError("Invalid MTGJSON ruling.")
            parse_day(ruling.get("date"))
        base = {
            "printing_id": printing,
            "face_index": face,
            "name": card.get("faceName") or card.get("name"),
            "mana_cost": card.get("manaCost"),
            "mana_value": str(card.get("faceManaValue", card.get("manaValue")))
            if card.get("faceManaValue", card.get("manaValue")) is not None
            else None,
            "type_line": card.get("originalType"),
            "rules_text": card.get("originalText"),
            "rulings": rulings,
            "observed_at": f"{observed.isoformat()}T00:00:00Z",
            "mtgjson_id": valid_uuid(key),
            "illustration_id": valid_uuid(
                card.get("identifiers", {}).get("scryfallIllustrationId")
            ),
            "variation_ids": _variation_ids(card.get("variations", [])),
            "promo_types": _promo_types(card.get("promoTypes", [])),
            "is_full_art": card.get("isFullArt", False) is True,
            "is_textless": card.get("isTextless", False) is True,
        }
        if (
            base["type_line"] is not None
            or base["rules_text"] is not None
            or rulings
            or base["mtgjson_id"]
            or base["promo_types"]
        ):
            yield base
        # Foreign data is used only when it identifies the exact Scryfall printing.
        for foreign in card.get("foreignData", []):
            if not isinstance(foreign, dict):
                continue
            foreign_id = valid_uuid(foreign.get("identifiers", {}).get("scryfallId"))
            if (
                foreign_id
                and foreign.get("name")
                and (foreign.get("text") is not None or foreign.get("type") is not None)
            ):
                yield {
                    **base,
                    "printing_id": foreign_id,
                    "name": foreign.get("faceName") or foreign["name"],
                    "type_line": foreign.get("type"),
                    "rules_text": foreign.get("text"),
                    # Parent identifiers describe the original language, not this exact printing.
                    "mtgjson_id": None,
                    "illustration_id": None,
                    "variation_ids": [],
                    "promo_types": [],
                    "is_full_art": False,
                    "is_textless": False,
                }


def _variation_ids(value: Any) -> list[str]:
    if not isinstance(value, list) or len(value) > 1024:
        raise ProviderResponseError("Invalid MTGJSON variations.")
    result = [valid_uuid(item) for item in value]
    if any(item is None for item in result):
        raise ProviderResponseError("Invalid MTGJSON variation identifier.")
    return sorted({item for item in result if item is not None})


def _promo_types(value: Any) -> list[str]:
    if (
        not isinstance(value, list)
        or len(value) > 64
        or any(not isinstance(item, str) or not 1 <= len(item) <= 80 for item in value)
    ):
        raise ProviderResponseError("Invalid MTGJSON treatment types.")
    return sorted(set(value))
