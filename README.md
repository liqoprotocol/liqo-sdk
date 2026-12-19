<div align="center">

# @liqo/sdk

**The official TypeScript & JavaScript SDK for Liqo — liquidity routing infrastructure.**

Convert between XLM and USDC on Stellar with one call. Liqo routes the conversion, so you do not manage token reserves.

[![npm version](https://img.shields.io/badge/npm-%40liqo%2Fsdk-0FFD41.svg?style=flat-square)](https://www.npmjs.com/package/@liqo/sdk)
[![License: MIT](https://img.shields.io/badge/License-MIT-0FFD41.svg?style=flat-square)](./LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6.svg?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Built on Stellar](https://img.shields.io/badge/Settles%20on-Stellar-000000.svg?style=flat-square)](./docs/INTRODUCTION.md#how-stellar-fits-in)

[Documentation](./docs/README.md) · [Quick Start](#quick-start) · [Examples](./examples) · [API Reference](./docs/API_REFERENCE.md)

</div>

---

> **Current release status: Testnet only.** The only supported conversions are **XLM ↔ USDC on the Stellar Testnet**. Fiat currencies, other assets, other chains, hosted checkout, `pay()` and payouts are **not available** in this release. Do not use real funds. Failed or mismatched deposits are held and handled manually; there is no automatic refund.

## Table of Contents

- [What is Liqo?](#what-is-liqo)
- [Why the SDK?](#why-the-sdk)
- [Installation](#installation)
- [Quick Start](#quick-start)
- [Authentication](#authentication)
- [Initializing the Client](#initializing-the-client)
- [Converting XLM and USDC](#converting-xlm-and-usdc)
- [Not available in this release](#not-available-in-this-release)
- [Quotes](#quotes)
- [Transactions](#transactions)
- [Webhooks](#webhooks)
- [Error Handling](#error-handling)
- [TypeScript Support](#typescript-support)
- [Framework & Runtime Compatibility](#framework--runtime-compatibility)
- [How Stellar Fits In](#how-stellar-fits-in)
- [API Reference](#api-reference)
- [Documentation](#documentation)
- [Examples](#examples)
- [Versioning](#versioning)
- [Contributing](#contributing)
- [License](#license)

## What is Liqo?

**Liqo is a liquidity routing API.** Your app calls `liqo.convert()`; Liqo returns a firm quote and deposit instructions, and once the deposit arrives it routes the conversion and sends the result to your recipient wallet. You do not hold reserves of several tokens or build swap infrastructure.

In this release that means XLM ↔ USDC on the Stellar Testnet. This SDK is the fastest way to use it from a **Node.js backend**.

## Why the SDK?

- ⚡ **One call to start a conversion** — `liqo.convert()` returns a firm quote and deposit instructions.
- 🔤 **Type-safe** — request and response types are derived from Liqo's canonical contracts.
- 🧭 **Honest states** — `state` tells you what is established; only `completed` means delivered, and `heldReason` explains a held deposit.
- 🔐 **Secure webhooks** — verify signed events with a single method (`liqo.webhooks.verify`).
- 🔁 **Resilient by default** — automatic retries with backoff, timeouts, and idempotency keys on writes.

## Installation

```bash
npm install @liqo/sdk
# or
pnpm add @liqo/sdk
# or
yarn add @liqo/sdk
```

**Requirements:** Node.js **18+**. The SDK is a server-side library — see [Framework & Runtime Compatibility](#framework--runtime-compatibility).

## Quick Start

Start your first Testnet conversion.

```ts
import { Liqo } from '@liqo/sdk';

const liqo = new Liqo(process.env.LIQO_API_KEY!, { environment: 'sandbox' });

// 1. Ask for a firm quote and deposit instructions.
const conversion = await liqo.convert({
  fromAsset: 'XLM',
  toAsset: 'USDC',
  amount: '2',
  recipientWallet: 'G...RECIPIENT', // Stellar Testnet address (must hold a USDC trustline)
});

console.log(conversion.transactionId);
console.log(conversion.quote.estimatedOutput, conversion.quote.expiresAt);
console.log(conversion.deposit.address, conversion.deposit.memo);

// 2. Send exactly `deposit.amount` of `deposit.asset` to `deposit.address`
//    with the memo, before the quote expires.

// 3. Wait for the outcome.
const tx = await liqo.waitForCompletion(conversion.transactionId);
console.log(tx.state, tx.heldReason);
```

Send the **exact** amount, in the **right asset**, with the **memo**, before the quote expires. Anything else is held, not converted.

The memo must be sent as a Stellar **ID memo** (`deposit.memoType` is `'id'`), for example `Memo.id(deposit.memo)` with `@stellar/stellar-sdk`. The same digits sent as a text memo are held.

## Authentication

Liqo authenticates with an **API key** sent as a Bearer token. You pass it when constructing the client; the SDK attaches it to every request. `convert()` needs a project key with the `transactions.write` scope.

```ts
const liqo = new Liqo(process.env.LIQO_API_KEY!);
```

- **Never expose your API key in a browser or mobile app.** The SDK is for server-side use only. Frontends should call *your* backend, which uses the SDK.

## Initializing the Client

```ts
import { Liqo } from '@liqo/sdk';

const liqo = new Liqo(process.env.LIQO_API_KEY!, {
  environment: 'sandbox',        // 'sandbox' (default) | 'production'
  timeoutMs: 15_000,             // per-request timeout (default 15s)
  retryAttempts: 3,              // retries on network errors / 429 (default 3)
  webhookSecret: 'whsec_...',    // enables liqo.webhooks.verify()
  debug: false,                  // logs requests/responses when true
  // baseUrl can be overridden to point at a specific deployment, e.g. the Testnet gateway
});
```

Set `baseUrl` to the gateway you were given for Testnet. Only Testnet is available in this release; do not point the SDK at a production deployment.

## Converting XLM and USDC

`liqo.convert(params)` maps to `POST /convert`.

| Field | Rules |
|---|---|
| `fromAsset`, `toAsset` | `XLM` or `USDC` only, and they must differ. XLM→XLM or USDC→USDC is refused with `VALIDATION_ERROR` (HTTP 400), and the SDK refuses it before any request. |
| `amount` | String or number, up to 7 decimal places. |
| `recipientWallet` | Stellar Testnet address. |

The result (`FirmConversion`) contains `transactionId`, a firm `quote` (`estimatedOutput`, `minimumOutput`, `fee`, `expiresAt`, …) and `deposit` (`address`, `memo`, `asset`, `amount`, `expiresAt`).

### States and held deposits

Read `state`, not `status`. Only `completed` means the recipient was paid.

| `state` | Meaning |
|---|---|
| `awaiting_deposit` | Waiting for your deposit |
| `expired` | Quote or deposit window passed |
| `processing` / `verifying` | Deposit received; converting or confirming delivery |
| `held` | A deposit arrived but was **not** converted; see `heldReason` |
| `completed` | Delivered |
| `failed` | Failed |

| `heldReason` | Cause |
|---|---|
| `wrong_amount` | Amount differs from the quote |
| `quote_expired` | Deposit arrived after the quote expired |
| `no_quote` | No matching quote found |
| `payout_unavailable` | Payout could not be made |

`heldReason` is `null` unless `state` is `held`. Held funds are **not refunded automatically**; they are handled manually. `waitForCompletion()` returns as soon as a transaction is held, since waiting longer will not change it.

## Not available in this release

These methods exist in the SDK for later releases but **do not work against the current Testnet deployment**:

- `liqo.pay()`, `liqo.payAndConfirm()` and `liqo.checkout.sessions.*` (hosted checkout)
- Fiat currencies (NGN, GHS, ZAR, USD, EUR, …)
- Assets other than XLM and USDC, and chains other than Stellar
- Payouts

Do not build against them yet. Their return types and behaviour may change.

## Quotes

Estimate output, fees, and expiry before converting.

```ts
const quote = await liqo.quote({
  amount: '2',
  fromAsset: 'XLM', // fromCurrency is accepted too
  toAsset: 'USDC',
  targetChain: 'stellar',
});

console.log(quote.estimatedOutput, quote.fee, quote.expiresAt);
```

Maps to `GET /quote`. Quotes are read-only and are an estimate; the firm quote that binds a conversion comes from `convert()`.

## Transactions

```ts
const tx = await liqo.transactions.retrieve('tx_123');
// liqo.getTransaction('tx_123') is an equivalent alias

console.log(tx.state, tx.heldReason, tx.txHash); // read `state`; only 'completed' means delivered

// Poll until the transaction reaches a terminal state:
const settled = await liqo.waitForCompletion('tx_123', { intervalMs: 2000, timeoutMs: 60_000 });
```

Maps to `GET /transaction/:id`. See [docs/TRANSACTIONS.md](./docs/TRANSACTIONS.md) for the full status model.

## Webhooks

Liqo sends signed webhooks for transaction lifecycle events. **Always verify the signature using the raw request body** before trusting a payload.

```ts
// Express example — note express.raw() to preserve the raw body
app.post('/webhooks/liqo', express.raw({ type: 'application/json' }), (req, res) => {
  try {
    const event = liqo.webhooks.verify({
      payload: req.body,      // raw Buffer/string — NOT a parsed object
      headers: req.headers,   // needs X-Liqo-Signature + X-Liqo-Timestamp
    });

    // event.event → 'transaction.completed', 'transaction.failed', …
    // event.data  → { transactionId, status, amount?, asset?, … }
    console.log(event.event, event.data.transactionId);
    res.sendStatus(200);
  } catch (err) {
    res.sendStatus(400); // invalid signature / timestamp
  }
});
```

The SDK verifies `HMAC-SHA256(sha256(webhookSecret), \`${timestamp}.${rawBody}\`)` against `X-Liqo-Signature`, with a 300-second timestamp tolerance for replay protection. This matches the platform's signer exactly. See [docs/WEBHOOKS.md](./docs/WEBHOOKS.md).

## Error Handling

`PROVIDER_UNAVAILABLE` and `UNSUPPORTED_PROVIDER` throw `LiqoProviderUnavailableError` and
`LiqoUnsupportedProviderError`, both subclasses of `LiqoUnavailableError`. Nothing was charged or
converted, and retrying will not help. `err.details` holds the server's code, message and request ID.

Every API error is thrown as a typed `LiqoApiError`; client-side/validation errors are `LiqoSdkError` (a subclass).

```ts
import { LiqoApiError, LiqoSdkError } from '@liqo/sdk';

try {
  await liqo.convert(/* … */);
} catch (err) {
  if (err instanceof LiqoSdkError) {
    // input/validation/network error raised by the SDK
  } else if (err instanceof LiqoApiError) {
    console.error(err.statusCode, err.code, err.message, err.requestId);
    // err.code is a canonical Liqo error code, e.g. VALIDATION_ERROR
  }
}
```

See [docs/ERROR_HANDLING.md](./docs/ERROR_HANDLING.md) for the full error-code reference.

## TypeScript Support

The SDK is written in strict TypeScript and ships self-contained type definitions. Request/response types are derived at build time from Liqo's canonical `@liqo/contracts` and **bundled into the package** — so you get the exact enums and fields the API accepts with **no extra dependency to install**. `@liqo/sdk` has a single runtime dependency (`axios`).

```ts
import type { ConvertParams, FirmConversion, HeldReason, QuoteResponse, TransactionResponse, VerifiedLiqoWebhookEvent } from '@liqo/sdk';
```

## Framework & Runtime Compatibility

The SDK targets **Node.js 18+** and works in any Node server framework — [Express](./examples/express), [NestJS](./examples/nestjs), [Next.js route handlers](./examples/nextjs), Fastify, and plain [Node scripts](./examples/node).

It uses Node's `crypto` and `Buffer` (for idempotency keys and webhook verification), so **edge/browser runtimes are not supported out of the box.** For Cloudflare Workers, Vercel Edge, Deno, or Bun, enable Node compatibility for your platform. See [examples/RUNTIME_COMPATIBILITY.md](./examples/RUNTIME_COMPATIBILITY.md).

**Browsers/mobile:** never use the SDK (or your API key) client-side. Call your own backend, which uses the SDK. See [examples/react](./examples/react).

## How Stellar Fits In

Liqo settles payments on the **Stellar network** — fast (seconds), low-cost, and stablecoin-native — so your customers' money arrives quickly and cheaply. As a developer you don't touch the blockchain: you call `pay()` and Liqo handles routing and settlement.

> **Current implementation:** Liqo currently leverages Stellar's existing network capabilities for settlement and payment infrastructure.
> **Future roadmap:** programmable payment workflows powered by Soroban, where they provide clear value.

More in [docs/INTRODUCTION.md](./docs/INTRODUCTION.md#how-stellar-fits-in).

## API Reference

Complete method-by-method reference: [docs/API_REFERENCE.md](./docs/API_REFERENCE.md).

| Method | Endpoint | Description |
|---|---|---|
| `liqo.convert(params)` | `POST /convert` | Firm quote + deposit instructions (Testnet XLM ↔ USDC) |
| `liqo.quote(params)` | `GET /quote` | Estimate output, fees, expiry |
| `liqo.transactions.retrieve(id)` | `GET /transaction/:id` | Fetch a transaction |
| `liqo.getTransaction(id)` | `GET /transaction/:id` | Alias of the above |
| `liqo.waitForCompletion(id, opts?)` | `GET /transaction/:id` (poll) | Poll until terminal |
| `liqo.webhooks.verify(params)` | — | Verify a signed webhook |
| `liqo.on(event, handler)` | — | Observe `request`/`response`/`error` |

`liqo.pay()` and `liqo.checkout.sessions.*` are not available in the current Testnet release (see [Not available in this release](#not-available-in-this-release)).

## Documentation

Full docs live in [`docs/`](./docs/README.md):

[Introduction](./docs/INTRODUCTION.md) · [Getting Started](./docs/GETTING_STARTED.md) · [Installation](./docs/INSTALLATION.md) · [Authentication](./docs/AUTHENTICATION.md) · [Payments](./docs/PAYMENTS.md) · [Checkout](./docs/CHECKOUT.md) · [Transactions](./docs/TRANSACTIONS.md) · [Webhooks](./docs/WEBHOOKS.md) · [Error Handling](./docs/ERROR_HANDLING.md) · [API Reference](./docs/API_REFERENCE.md) · [Best Practices](./docs/BEST_PRACTICES.md) · [Troubleshooting](./docs/TROUBLESHOOTING.md) · [FAQ](./docs/FAQ.md) · [Migration Guide](./docs/MIGRATION_GUIDE.md) · [Versioning](./docs/VERSIONING.md)

## Examples

Runnable examples in [`examples/`](./examples): [node](./examples/node) · [express](./examples/express) · [nestjs](./examples/nestjs) · [nextjs](./examples/nextjs) · [react](./examples/react) · [runtime compatibility](./examples/RUNTIME_COMPATIBILITY.md).

## Versioning

`@liqo/sdk` follows [Semantic Versioning](https://semver.org). See [CHANGELOG.md](./CHANGELOG.md) and [docs/VERSIONING.md](./docs/VERSIONING.md).

## Contributing

Contributions are welcome — see [CONTRIBUTING.md](./CONTRIBUTING.md) and our [Code of Conduct](./CODE_OF_CONDUCT.md). Report vulnerabilities via [SECURITY.md](./SECURITY.md).

## License

[MIT](./LICENSE) © Liqo

<div align="center"><sub>Global Payments Infrastructure for Modern Businesses · <a href="https://liqo.network">liqo.network</a></sub></div>
