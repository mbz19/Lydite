"""Daily spend cap (RSS_PIPELINE §8): price each response's usage, track it per ET day in state/spend.json, and
refuse any call that could push the day past daily_spend_cap_usd."""
from __future__ import annotations

from dataclasses import dataclass, field


class BudgetExceeded(Exception):
    pass


@dataclass
class Budget:
    cap_usd: float
    prices: dict  # model → {in, out} USD per million tokens
    spend: dict  # state/spend.json: {"YYYY-MM-DD": usd}
    day: str
    skipped: list[str] = field(default_factory=list)
    calls: int = 0

    @property
    def spent(self) -> float:
        return float(self.spend.get(self.day, 0.0))

    def cost(self, model: str, in_tokens: int, out_tokens: int) -> float:
        p = self.prices[model]
        return (in_tokens * p["in"] + out_tokens * p["out"]) / 1_000_000

    def reserve(self, model: str, est_in: int, max_out: int, what: str) -> None:
        """Refuse a call whose worst case (estimated input + max output) would exceed the cap."""
        worst = self.cost(model, est_in, max_out)
        if self.spent + worst > self.cap_usd + 1e-12:
            self.skipped.append(what)
            raise BudgetExceeded(f"{what}: ${self.spent:.4f} spent + ${worst:.4f} worst case > cap ${self.cap_usd:.2f}")

    def record(self, model: str, usage) -> float:
        tokens_in = (getattr(usage, "input_tokens", 0) or 0) + (getattr(usage, "cache_creation_input_tokens", 0) or 0)
        c = self.cost(model, tokens_in, getattr(usage, "output_tokens", 0) or 0)
        cached = getattr(usage, "cache_read_input_tokens", 0) or 0
        c += cached * self.prices[model]["in"] * 0.1 / 1_000_000
        self.spend[self.day] = round(self.spent + c, 6)
        self.calls += 1
        return c
