from __future__ import annotations

import asyncio
import json
import signal
from typing import Any


def decode_json_payload(raw_bytes: bytes | None) -> Any:
    """Decodifica un payload JSON UTF-8 recibido desde Kafka."""
    if raw_bytes is None:
        return None
    return json.loads(raw_bytes.decode("utf-8"))


def install_signal_handlers(
    loop: asyncio.AbstractEventLoop,
    stop_event: asyncio.Event,
) -> None:
    """Registra manejadores SIGINT/SIGTERM compatibles con Linux y Windows."""
    for sig in (signal.SIGINT, signal.SIGTERM):
        try:
            loop.add_signal_handler(sig, stop_event.set)
        except NotImplementedError:
            signal.signal(sig, lambda *_args: stop_event.set())
