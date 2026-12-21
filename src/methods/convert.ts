import { ConvertParams, FirmConversion } from '../types';
import { LiqoSdkError } from '../utils/request';
import { toAmount } from '../utils/amount';
import { LiqoClientLike } from '../client';

const STELLAR_ADDRESS = /^G[A-Z2-7]{55}$/;

/**
 * Asks for a firm quote and deposit instructions (XLM and USDC on Stellar
 * Testnet). Nothing converts until the exact amount is received with the memo
 * before the quote expires: sending it is how the quote is accepted, and a quote
 * is used at most once.
 *
 * The request is never retried automatically. If it fails without a response, repeat
 * it with the same `idempotencyKey`: the platform then returns the first result instead
 * of creating a second transaction. Without a key, check your transactions first.
 */
export async function convert(client: LiqoClientLike, params: ConvertParams): Promise<FirmConversion> {
  const amount = toAmount(params.amount);
  for (const [name, value] of [['fromAsset', params.fromAsset], ['toAsset', params.toAsset]] as const) {
    if (value !== 'XLM' && value !== 'USDC') throw new LiqoSdkError(`${name} must be XLM or USDC`);
  }
  if (params.fromAsset === params.toAsset) throw new LiqoSdkError('fromAsset and toAsset must be different');
  if (params.recipientWallet !== undefined && !STELLAR_ADDRESS.test(params.recipientWallet)) throw new LiqoSdkError('recipientWallet must be a Stellar address');
  if (params.recipientWalletId !== undefined && !params.recipientWalletId.trim()) throw new LiqoSdkError('recipientWalletId must not be empty');

  const data = await client.post<Omit<FirmConversion, "status" | "checkoutUrl"> & { checkout?: { statusToken?: string; path?: string } }>(
    '/convert',
    { fromAsset: params.fromAsset, toAsset: params.toAsset, amount, recipientWalletId: params.recipientWalletId, recipientWallet: params.recipientWallet, targetChain: 'stellar', metadata: params.metadata },
    { retry: false, idempotencyKey: params.idempotencyKey }
  );
  if (!data?.deposit?.memo || !data?.quote?.quoteId) throw new LiqoSdkError('The response did not contain a firm quote');

  const token = data.checkout?.statusToken;
  return {
    transactionId: data.transactionId,
    status: 'awaiting_deposit',
    quote: data.quote,
    deposit: data.deposit,
    checkoutUrl: token
      ? `${client.checkoutBaseUrl.replace(/\/+$/, '')}${data.checkout?.path}?token=${encodeURIComponent(token)}`
      : undefined,
  };
}
