import { QuoteInput, QuoteResponse } from '../types';
import { LiqoSdkError } from '../utils/request';
import { normalizeQuoteResponse } from '../utils/normalize';
import { validateQuoteParams } from '../utils/validate';
import { toAmount } from '../utils/amount';
import { LiqoClientLike } from '../client';

export async function quote(client: LiqoClientLike, input: QuoteInput): Promise<QuoteResponse> {
  if (input.fromAsset !== undefined && input.fromCurrency !== undefined && input.fromAsset !== input.fromCurrency) {
    throw new LiqoSdkError('fromAsset and fromCurrency must match when both are given; use fromAsset');
  }
  const params = { ...input, fromCurrency: (input.fromAsset ?? input.fromCurrency) as string };
  validateQuoteParams(params);
  const response = await client.get<unknown>('/quote', {
    query: {
      fromAsset: params.fromCurrency,
      toAsset: params.toAsset,
      amount: toAmount(params.amount),
      targetChain: params.targetChain,
    },
  });

  return normalizeQuoteResponse(response);
}
