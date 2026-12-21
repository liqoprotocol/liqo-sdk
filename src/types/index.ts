import type {
  CreateCheckoutSessionRequest,
  ErrorResponse,
  PublicCheckoutSession,
  SuccessResponse,
  TransactionStatus,
  TransactionWebhookPayload,
} from '@liqo/contracts';

export interface LiqoOptions {
  baseUrl?: string;
  checkoutBaseUrl?: string;
  timeout?: number;
  timeoutMs?: number;
  retryAttempts?: number;
  environment?: 'sandbox' | 'production';
  debug?: boolean;
  webhookSecret?: string;
  polling?: {
    intervalMs?: number;
    timeoutMs?: number;
  };
}

/** What `liqo.pay()` accepts: the source asset as `fromAsset`, or as the older `fromCurrency`. */
export type PayInput = Omit<PayParams, 'fromCurrency'> &
  ({ fromAsset: PayParams['fromCurrency']; fromCurrency?: PayParams['fromCurrency'] } | { fromCurrency: PayParams['fromCurrency']; fromAsset?: PayParams['fromCurrency'] });

export interface PayParams {
  amount: number;
  fromCurrency: CreateCheckoutSessionRequest['fromAsset'];
  toAsset: CreateCheckoutSessionRequest['toAsset'];
  toWallet: string;
  payerEmail: string;
  successUrl: string;
  cancelUrl: string;
  idempotencyKey?: string;
  targetChain?: 'stellar' | 'solana' | 'ethereum';
  sourceCountry?: string;
  method?: 'bank_transfer' | 'card';
  expiresInMinutes?: number;
  metadata?: Record<string, unknown>;
}

export type CheckoutSessionCreateParams = CreateCheckoutSessionRequest & {
  idempotencyKey?: string;
};

export interface CheckoutSessionCreateResponse {
  checkoutUrl: string;
  session: PublicCheckoutSession;
}

/**
 * What `liqo.quote()` accepts. Send the source asset as `fromAsset` (the same name `convert()` uses)
 * or as `fromCurrency`; if you send both they must match.
 */
export type QuoteInput = Omit<QuoteParams, 'fromCurrency'> &
  ({ fromAsset: string; fromCurrency?: string } | { fromCurrency: string; fromAsset?: string });

export interface QuoteParams {
  /** Prefer a decimal string. */
  amount: string | number;
  fromCurrency: string;
  toAsset: string;
  targetChain?: 'stellar' | 'solana' | 'ethereum';
}

export type PayResponse = CheckoutSessionCreateResponse;

export interface QuoteResponse {
  /** The source asset, under the name the requests use. Same value as `fromCurrency`. */
  fromAsset: string;
  fromCurrency: string;
  toAsset: string;
  /** Decimal strings. This quote is indicative: only convert() returns a firm one. */
  inputAmount: string;
  estimatedOutput: string;
  fee: string;
  feeAsset?: string;
  expiresAt: string | null;
  indicative: true;
}

export interface ConvertParams {
  fromAsset: 'XLM' | 'USDC';
  toAsset: 'XLM' | 'USDC';
  amount: string | number;
  /** ID of a saved receiving wallet. Preferred. */
  recipientWalletId?: string;
  /** A raw address. The platform accepts it only when it matches a saved receiving wallet. */
  recipientWallet?: string;
  /** Reuse the same value when you repeat a request, so it cannot create a second transaction. */
  idempotencyKey?: string;
  metadata?: Record<string, unknown>;
}

export interface FirmQuote {
  quoteId: string;
  sourceAsset: string;
  destinationAsset: string;
  sourceIssuer: string | null;
  destinationIssuer: string | null;
  network: 'stellar:testnet' | 'stellar:public';
  inputAmount: string;
  swapAmount?: string;
  estimatedOutput: string;
  minimumOutput: string;
  fee: { asset: string; base: string; percentage: string; total: string; baseFeeUsd: string; rateSource: string };
  expiresAt: string;
}

export interface DepositInstructions {
  network: 'stellar';
  address: string;
  memo: string;
  /** Stellar memo type to send `memo` as. A text memo is held, not converted. */
  memoType?: 'id';
  asset: string;
  assetIssuer: string | null;
  amount: string;
  expiresAt: string;
}

export interface FirmConversion {
  transactionId: string;
  status: 'awaiting_deposit';
  quote: FirmQuote;
  deposit: DepositInstructions;
  checkoutUrl?: string;
}

/**
 * What is established about a transaction. Treat only `completed` as delivered.
 */
export type TransactionState = 'awaiting_deposit' | 'expired' | 'processing' | 'verifying' | 'held' | 'completed' | 'failed';

/** Why a received deposit was not converted. Only present while `state` is `held`. */
export type HeldReason = 'wrong_amount' | 'quote_expired' | 'no_quote' | 'payout_unavailable';

export interface TransactionResponse {
  transactionId: string;
  status: TransactionStatus | string;
  state: TransactionState;
  /** The deposit arrived but will not be converted (state `held`); null otherwise. */
  heldReason: HeldReason | null;
  /** Decimal strings; null when unknown, never zero. */
  amount: string | null;
  asset: string;
  estimatedOutput: string | null;
  actualOutput: string | null;
  fee: string | null;
  feeAsset: string | null;
  txHash: string | null;
  /** Set when delivery cannot be verified for this record. */
  deliveryVerification?: 'unverified_shared_settlement';
  type: 'swap' | 'payout' | 'onramp';
  estimatedTimeMs?: number;
  error?: {
    message: string;
  };
}

export interface BackendErrorShape {
  error?: string;
  message?: string;
}

export type SuccessEnvelope<T> = SuccessResponse<T>;
export type ErrorEnvelope = ErrorResponse;

export interface RequestOptions {
  query?: Record<string, string | number | boolean | undefined>;
  headers?: Record<string, string>;
  idempotencyKey?: string;
  /** false: never repeat this request automatically. */
  retry?: boolean;
}

export interface InternalPayPayload {
  from_asset: string;
  to_asset: string;
  input_amount: number;
  destination_wallet: string;
  idempotency_key?: string;
  target_chain?: 'stellar' | 'solana' | 'ethereum';
  source_country?: string;
  metadata?: Record<string, unknown>;
}

export interface VerifiedWebhookEvent<T = Record<string, unknown>> {
  valid: true;
  event: T;
}

export interface WebhookVerifyParams {
  payload: string | Buffer;
  headers: Record<string, string | string[] | undefined>;
  secret?: string;
  toleranceSeconds?: number;
}

export type VerifiedLiqoWebhookEvent = VerifiedWebhookEvent<TransactionWebhookPayload>;

export type LiqoEventName = 'request' | 'response' | 'error';

export interface LiqoRequestEvent {
  method: 'GET' | 'POST';
  path: string;
  body?: unknown;
  headers?: Record<string, string>;
  attempt: number;
}

export interface LiqoResponseEvent {
  method: 'GET' | 'POST';
  path: string;
  data: unknown;
  attempt: number;
}

export interface LiqoErrorEvent {
  method: 'GET' | 'POST';
  path: string;
  error: unknown;
  attempt: number;
}
