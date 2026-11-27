"""A small thread-safe TTL cache (per process)."""

import threading
import time
from collections.abc import Callable, Hashable
from typing import Any


class TTLCache:
    def __init__(self, ttl_seconds: float, max_entries: int = 256, clock=time.monotonic):
        self._ttl = ttl_seconds
        self._max_entries = max_entries
        self._clock = clock
        self._entries: dict[Hashable, tuple[float, Any]] = {}
        self._generation = 0
        self._lock = threading.Lock()

    def get_or_set(self, key: Hashable, loader: Callable[[], Any]) -> Any:
        """Return the cached value, or load it. Callers must not mutate the result."""
        with self._lock:
            entry = self._entries.get(key)
            if entry and entry[0] > self._clock():
                return entry[1]
            generation = self._generation

        value = loader()  # outside the lock so slow queries do not block other requests

        with self._lock:
            # Skip storing if a write invalidated the cache while we were loading.
            if self._ttl > 0 and generation == self._generation:
                if len(self._entries) >= self._max_entries:
                    self._entries.pop(next(iter(self._entries)))
                self._entries[key] = (self._clock() + self._ttl, value)
        return value

    def clear(self) -> None:
        with self._lock:
            self._generation += 1
            self._entries.clear()
