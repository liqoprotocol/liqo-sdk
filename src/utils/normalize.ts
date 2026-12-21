import { HeldReason, QuoteResponse, TransactionResponse, TransactionState } from '../types';

interface LegacyPayResponse {
  transactionId: string;
  status: 'pending' | 'completed' | 'failed' | 'requires_action';
  estimatedOutput: number;
  txHash: string | null;
  type: 'swap' | 'payout' | 'onramp';
  estimatedTimeMs?: number;
  checkoutUrl?: string;
  error?: {
    message: string;
  };
}

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

function readString(record: Record<string, unknown>, ...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.length > 0) return value;
  }
  return undefined;
}

function readNumber(record: Record<string, unknown>, ...keys: string[]): number | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.length > 0) {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return undefined;
}

/** A money value exactly as sent. Never parsed. */
function readAmount(record: Record<string, unknown>, ...keys: string[]): string | null {
  return readString(record, ...keys) ?? null;
}

const HELD_REASONS: HeldReason[] = ['wrong_amount', 'quote_expired', 'no_quote', 'payout_unavailable'];
const STATES: TransactionState[] = ['awaiting_deposit', 'expired', 'processing', 'verifying', 'held', 'completed', 'failed'];

function readEstimatedTime(record: Record<string, unknown>): number | undefined {
  const route = asRecord(record['routeUsed'] ?? record['route_used']);
  return readNumber(
    route,
    'totalEstimatedLatencyMs',
    'total_estimated_latency_ms',
    'estimatedLatencyMs',
    'estimated_latency_ms'
  );
}

function readFailureReason(record: Record<string, unknown>): string | undefined {
  const metadata = asRecord(record['metadata']);
  return readString(metadata, 'failureReason', 'failure_reason');
}

export function normalizeStatus(status: string | undefined): 'pending' | 'completed' | 'failed' | 'requires_action' {
  switch (status) {
    case 'completed':
      return 'completed';
    case 'failed':
    case 'expired':
    case 'cancelled':
    case 'reverted':
    case 'reversed':
      return 'failed';
    case 'requires_action':
    case 'fiat_pending':
      return 'requires_action';
    default:
      return 'pending';
  }
}

export function isTerminalStatus(status: string | undefined): boolean {
  const normalized = normalizeStatus(status);
  return normalized === 'completed' || normalized === 'failed';
}

function readTxHash(record: Record<string, unknown>): string | null {
  const direct = readString(record, 'txHash', 'tx_hash', 'stellar_tx_hash');
  if (direct) return direct;

  const providerRefs = asRecord(record['providerRefs'] ?? record['provider_refs']);
  const finalSettlement = asRecord(providerRefs['finalSettlement'] ?? providerRefs['final_settlement']);
  return readString(finalSettlement, 'txHash', 'tx_hash') ?? null;
}

export function normalizePayResponse(
  payload: unknown,
  config: { checkoutBaseUrl?: string } = {}
): LegacyPayResponse {
  const record = asRecord(payload);
  const status = normalizeStatus(readString(record, 'status'));
  const failureReason = readFailureReason(record);
  const fiatIntent = asRecord(record['fiat_intent']);
  const fiatIntentId = readString(fiatIntent, 'id');
  const legacyPaymentUrl = readString(record, 'payment_url', 'paymentUrl');
  const checkoutBaseUrl = config.checkoutBaseUrl ?? 'https://checkout.liqo.network';

  return {
    transactionId: readString(record, 'transaction_id', 'transactionId', 'id') ?? '',
    status,
    estimatedOutput: readNumber(record, 'estimated_output', 'estimatedOutput') ?? 0,
    txHash: readTxHash(record),
    type: status === 'requires_action' ? 'onramp' : 'swap',
    estimatedTimeMs: readEstimatedTime(record),
    checkoutUrl: status === 'requires_action'
      ? fiatIntentId
        ? `${checkoutBaseUrl.replace(/\/+$/, '')}/pay/${fiatIntentId}`
        : legacyPaymentUrl
      : undefined,
    error: status === 'failed'
      ? { message: failureReason ?? 'Operation failed' }
      : undefined,
  };
}

export function normalizeQuoteResponse(payload: unknown): QuoteResponse {
  const record = asRecord(payload);

  return {
    fromAsset: readString(record, 'from_asset', 'fromAsset') ?? '',
    fromCurrency: readString(record, 'from_asset', 'fromAsset') ?? '',
    toAsset: readString(record, 'to_asset', 'toAsset', 'destination_asset', 'destinationAsset') ?? '',
    inputAmount: readAmount(record, 'input_amount', 'inputAmount', 'amount') ?? '',
    estimatedOutput: readAmount(record, 'estimated_output', 'estimatedOutput') ?? '',
    fee: readAmount(record, 'fee') ?? '',
    feeAsset: readString(record, 'feeAsset', 'fee_asset'),
    expiresAt: readString(record, 'expires_at', 'expiresAt') ?? null,
    indicative: true,
  };
}

export function normalizeTransactionResponse(payload: unknown): TransactionResponse {
  const record = asRecord(payload);
  const reported = readString(record, 'state') as TransactionState | undefined;
  // Without a recognised state from the server, nothing is assumed delivered.
  const state: TransactionState = reported && STATES.includes(reported) ? reported : 'verifying';
  // "completed" requires both the status and the verified state.
  const claimed = normalizeStatus(readString(record, 'status'));
  const status = claimed === 'completed' && state !== 'completed' ? 'pending' : claimed;
  const failureReason = readFailureReason(record);

  return {
    transactionId: readString(record, 'transaction_id', 'transactionId', 'id') ?? '',
    status,
    state,
    heldReason: state === 'held' ? (HELD_REASONS.find(r => r === readString(record, 'held_reason', 'heldReason')) ?? null) : null,
    amount: readAmount(record, 'amount'),
    fee: readAmount(record, 'fee'),
    feeAsset: readString(record, 'feeAsset', 'fee_asset') ?? null,
    deliveryVerification: readString(record, 'delivery_verification') as 'unverified_shared_settlement' | undefined,
    asset:
      readString(record, 'destinationAsset', 'destination_asset', 'to_asset', 'asset') ??
      readString(record, 'sourceAsset', 'source_asset') ??
      '',
    estimatedOutput: readAmount(record, 'estimated_output', 'estimatedOutput'),
    actualOutput: state === 'completed' ? readAmount(record, 'actual_output', 'actualOutput') : null,
    txHash: state === 'completed' ? readTxHash(record) : null,
    type: 'swap',
    estimatedTimeMs: readEstimatedTime(record),
    error: status === 'failed'
      ? { message: failureReason ?? 'Operation failed' }
      : undefined,
  };
}
