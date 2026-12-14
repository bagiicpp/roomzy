"""Issue #39: small in-memory caches for the external providers.

Render's free instance runs one process, so a dict is enough; a restart empties
it, which only costs a few extra provider calls. Only successful answers are
cached, so a provider failure is retried on the next request.
"""

import threading
import time
from collections import OrderedDict
from collections.abc import Callable, Hashable


class TTLCache:
    """Values kept for `ttl_seconds`; the least recently used go past `max_entries`."""

    def __init__(
        self,
        ttl_seconds: float,
        max_entries: int = 1000,
        clock: Callable[[], float] = time.monotonic,
    ):
        self.ttl_seconds = ttl_seconds
        self.max_entries = max_entries
        self.clock = clock
        self.entries: OrderedDict[Hashable, tuple[float, object]] = OrderedDict()
        # Sync endpoints run in FastAPI's threadpool. Held for the dict only,
        # never during fetch(), so a slow provider does not block other requests;
        # two requests missing the same key may then both fetch it.
        self.lock = threading.Lock()

    def get_or_fetch(self, key: Hashable, fetch: Callable[[], object]):
        """The cached value for `key`, or `fetch()`'s, cached if it does not raise."""
        now = self.clock()
        with self.lock:
            if key in self.entries:
                stored_at, value = self.entries[key]
                if now - stored_at < self.ttl_seconds:
                    self.entries.move_to_end(key)
                    return value
                del self.entries[key]
        value = fetch()
        with self.lock:
            self.entries[key] = (now, value)
            if len(self.entries) > self.max_entries:
                self.entries.popitem(last=False)
        return value

    def clear(self) -> None:
        with self.lock:
            self.entries.clear()


def rounded(point: tuple[float, float]) -> tuple[float, float]:
    """Coordinates to 4 decimals (about 11 m), so nearby repeats share a key."""
    return round(point[0], 4), round(point[1], 4)
