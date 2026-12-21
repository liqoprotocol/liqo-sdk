import { PayInput, PayParams, PayResponse } from '../types';
import { validatePayParams } from '../utils/validate';
import { LiqoSdkError } from '../utils/request';
import { LiqoClientLike } from '../client';
import { createCheckoutSession } from './checkout';

function mapPayParams(params: PayParams) {
  return {
    fromAsset: params.fromCurrency,
    toAsset: params.toAsset,
    amount: params.amount,
    recipientWallet: params.toWallet,
    payerEmail: params.payerEmail,
    successUrl: params.successUrl,
    cancelUrl: params.cancelUrl,
    targetChain: params.targetChain,
    sourceCountry: params.sourceCountry,
    method: params.method,
    expiresInMinutes: params.expiresInMinutes,
    metadata: params.metadata,
    idempotencyKey: params.idempotencyKey,
  };
}

export async function pay(client: LiqoClientLike, input: PayInput): Promise<PayResponse> {
  if (input.fromAsset !== undefined && input.fromCurrency !== undefined && input.fromAsset !== input.fromCurrency) {
    throw new LiqoSdkError('fromAsset and fromCurrency must match when both are given; use fromAsset');
  }
  const params = { ...input, fromCurrency: input.fromAsset ?? input.fromCurrency } as PayParams;
  validatePayParams(params);
  const payload = mapPayParams(params);
  client.logDebug('Mapped checkout session payload', payload);
  return createCheckoutSession(client, payload);
}
