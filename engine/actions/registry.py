"""Action registry for local Zayn actions.

The registry is intentionally small and explicit. Zayn may propose actions, but
executors only run after confirmation.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Callable

from engine.actions.schemas import ACTION_LABELS


Executor = Callable[[dict[str, Any]], dict[str, Any]]


@dataclass(frozen=True)
class ActionDefinition:
    type: str
    label: str
    requires_confirmation: bool
    executor: Executor | None = None


_REGISTRY: dict[str, ActionDefinition] = {
    action_type: ActionDefinition(
        type=action_type,
        label=label,
        requires_confirmation=True,
        executor=None,
    )
    for action_type, label in ACTION_LABELS.items()
}


def register_executor(action_type: str, executor: Executor) -> None:
    current = _REGISTRY[action_type]
    _REGISTRY[action_type] = ActionDefinition(
        type=current.type,
        label=current.label,
        requires_confirmation=current.requires_confirmation,
        executor=executor,
    )


def get_action_definition(action_type: str) -> ActionDefinition | None:
    return _REGISTRY.get(action_type)


def list_action_definitions() -> list[dict[str, Any]]:
    return [
        {
            "type": item.type,
            "label": item.label,
            "requires_confirmation": item.requires_confirmation,
        }
        for item in _REGISTRY.values()
    ]

