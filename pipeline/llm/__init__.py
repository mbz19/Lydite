"""Claude stages (RSS_PIPELINE §8). AI mode only, and only with llm.enabled (or --llm).

Nothing here is imported in headline mode: run.py imports this package lazily behind the mode check, and the
`anthropic` SDK is imported only inside make_client(). The client is a bare anthropic.Anthropic(): it never takes
api_key= and never reads the key, so the SDK resolves ANTHROPIC_API_KEY, then the `ant` CLI profile.
"""


def make_client():
    import anthropic  # noqa: PLC0415 — deliberately lazy

    return anthropic.Anthropic()


def prices_ready(config: dict) -> str | None:
    """None when every model price is filled in; otherwise why llm runs are refused."""
    prices = config.get("llm", {}).get("prices_per_mtok", {})
    for model in config.get("llm", {}).get("models", {}).values():
        p = prices.get(model, {})
        if not isinstance(p.get("in"), (int, float)) or not isinstance(p.get("out"), (int, float)):
            return f"llm.prices_per_mtok for {model} is TODO: fill it from Anthropic's pricing page before enabling the LLM"
    return None
