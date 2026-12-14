"""Issue #39: per-client request limits for /analyze and /geocode.

Fixed windows: each client may make `limit` requests per window of
`window_seconds`; the counts start over when a new window begins. Above the
limit the endpoint answers 429 `rate_limited` with a Retry-After header.

The limits protect the providers' free quotas, which are shared by every user.
OpenRouteService's free matrix quota (500 a day, 40 a minute) is the tightest;
one Analysis uses up to two matrix calls.
"""

import math
import threading
import time
from collections.abc import Callable

from fastapi import HTTPException, Request


class RateLimiter:
    def __init__(
        self,
        limit: int,
        window_seconds: float,
        clock: Callable[[], float] = time.monotonic,
    ):
        self.limit = limit
        self.window_seconds = window_seconds
        self.clock = clock
        self.window = None
        self.counts: dict[str, int] = {}
        self.lock = threading.Lock()  # sync endpoints run in FastAPI's threadpool

    def check(self, client: str) -> None:
        """Count one request; raise 429 if the client is over the limit."""
        now = self.clock()
        window = math.floor(now / self.window_seconds)
        with self.lock:
            if window != self.window:
                self.window, self.counts = window, {}
            self.counts[client] = self.counts.get(client, 0) + 1
            over = self.counts[client] > self.limit
        if over:
            retry_after = (window + 1) * self.window_seconds - now
            raise HTTPException(
                status_code=429,
                detail="rate_limited",
                headers={"Retry-After": str(math.ceil(retry_after))},
            )


def client_id(request: Request) -> str:
    """The caller's address: the first in X-Forwarded-For behind Render's proxy.

    A client can put its own address there too and so dodge the limit; that is
    accepted, since the limit guards against runaway apps, not attackers.
    """
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"
