"""Üretim güvenliği ve heuristic fallback politikası testleri."""

import pytest

from app.core.config import Settings
from app.services.analyzer import _guard_heuristic_decision
from app.services.scoring import Decision


def test_heuristic_fallback_disabled_by_default() -> None:
    assert Settings().allow_heuristic_fallback is False


@pytest.mark.parametrize("environment", ["development", "test"])
def test_heuristic_fallback_requires_explicit_non_production_opt_in(
    environment: str,
) -> None:
    settings = Settings(environment=environment, allow_heuristic_fallback=True)
    assert settings.allow_heuristic_fallback is True


def test_production_with_heuristic_fallback_enabled_is_rejected() -> None:
    with pytest.raises(ValueError, match="ALLOW_HEURISTIC_FALLBACK"):
        Settings(environment="production", allow_heuristic_fallback=True)


def test_unknown_environment_is_rejected() -> None:
    with pytest.raises(ValueError, match="ENVIRONMENT"):
        Settings(environment="staging", allow_heuristic_fallback=True)


def test_heuristic_auto_accept_is_downgraded_to_manual_review() -> None:
    decision = _guard_heuristic_decision(
        Decision(
            outcome="auto_accept",
            status="auto_approved",
            reason="test",
        )
    )

    assert decision.outcome == "manual_review"
    assert decision.status == "pending_review"
