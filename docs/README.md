# @liqo/sdk Documentation

> **Current availability.** Stellar XLM and USDC asset flows are being validated on Testnet only.
> Fiat collection and conversion are currently unavailable: fiat quotes, checkout, tips and top-ups are rejected.
> BTC, ETH, SOL and USDT delivery is not supported. Paystack and Flutterwave are not sandbox-certified.
> Mock conversion is not a real payment capability. Fiat examples show the request shape; the API will reject them.

The official SDK for **Liqo.** Call the API from a Node.js backend.

## Start Here

- [Introduction](./INTRODUCTION.md) — what Liqo is and how the SDK fits
- [Getting Started](./GETTING_STARTED.md) — first payment in 5 minutes
- [Installation](./INSTALLATION.md) — install & configure

## Guides

| Doc | What it covers |
|---|---|
| [Authentication](./AUTHENTICATION.md) | API keys, environments, security |
| [Payments](./PAYMENTS.md) | `pay()` and the payment lifecycle |
| [Checkout](./CHECKOUT.md) | Hosted checkout sessions |
| [Transactions](./TRANSACTIONS.md) | Retrieve, poll, status model |
| [Webhooks](./WEBHOOKS.md) | Verify signed events securely |
| [Error Handling](./ERROR_HANDLING.md) | Error types and codes |

## Reference

| Doc | What it covers |
|---|---|
| [API Reference](./API_REFERENCE.md) | Every method, param, and return type |
| [Best Practices](./BEST_PRACTICES.md) | Production recommendations |
| [Troubleshooting](./TROUBLESHOOTING.md) | Common issues & fixes |
| [FAQ](./FAQ.md) | Frequent questions |
| [Migration Guide](./MIGRATION_GUIDE.md) | Upgrading between versions |
| [Versioning](./VERSIONING.md) | SemVer & release policy |

## Runnable Examples

See [`examples/`](../examples): [node](../examples/node) · [express](../examples/express) · [nestjs](../examples/nestjs) · [nextjs](../examples/nextjs) · [react](../examples/react).

---

> **Source of truth.** Everything here is verified against the Liqo platform contract (`@liqo/contracts`). If you spot a discrepancy between the SDK and the API, please [open an issue](https://github.com/liqoprotocol/liqo-sdk/issues/new/choose).
