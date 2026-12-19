import axios from 'axios';
import { isRetryable, Liqo, LiqoApiError } from '../index';

jest.mock('axios');
const http = { get: jest.fn(), post: jest.fn() };
(axios as jest.Mocked<typeof axios>).create = jest.fn().mockReturnValue(http as never);
(axios as jest.Mocked<typeof axios>).isAxiosError = jest.fn((v: unknown) => Boolean((v as { isAxiosError?: boolean })?.isAxiosError)) as never;

const wallet = 'G' + 'A'.repeat(55);
const response = {
  success: true,
  data: {
    transactionId: 't1', status: 'crypto_pending',
    quote: { quoteId: 'q1', inputAmount: '2.0000000', minimumOutput: '1.0000000', fee: { total: '0.2560000', asset: 'USDC' } },
    deposit: { address: wallet, memo: '12', amount: '2.0000000', asset: 'USDC' },
    checkout: { statusToken: 'a.b', path: '/convert/t1' },
  },
};
const client = () => new Liqo('sk_test_1', { retryAttempts: 3 });

describe('convert', () => {
  beforeEach(() => jest.clearAllMocks());

  it('sends the exact amount string and returns the firm quote and instructions', async () => {
    http.post.mockResolvedValue({ data: response });
    const result = await client().convert({ fromAsset: 'USDC', toAsset: 'XLM', amount: '2.0000001', recipientWallet: wallet });

    expect(http.post.mock.calls[0]![1]).toMatchObject({ amount: '2.0000001' });
    expect(result).toMatchObject({ status: 'awaiting_deposit', quote: { quoteId: 'q1' }, deposit: { memo: '12', amount: '2.0000000' } });
    expect(result.checkoutUrl).toBe('https://checkout.liqo.network/convert/t1?token=a.b');
  });

  it('sends recipientWalletId and needs no address', async () => {
    http.post.mockResolvedValue({ data: response });
    await client().convert({ fromAsset: 'USDC', toAsset: 'XLM', amount: '2', recipientWalletId: 'wallet-id-1' });
    expect(http.post.mock.calls[0]![1]).toMatchObject({ recipientWalletId: 'wallet-id-1' });
  });

  it('can send neither, so the account default wallet is used', async () => {
    http.post.mockResolvedValue({ data: response });
    await client().convert({ fromAsset: 'USDC', toAsset: 'XLM', amount: '2' });
    expect(http.post.mock.calls[0]![1]).not.toHaveProperty('recipientWallet', expect.any(String));
  });

  it('refuses an empty recipientWalletId before calling the API', async () => {
    await expect(client().convert({ fromAsset: 'USDC', toAsset: 'XLM', amount: '2', recipientWalletId: ' ' })).rejects.toThrow('recipientWalletId');
    expect(http.post).not.toHaveBeenCalled();
  });

  it('is never retried automatically', async () => {
    http.post.mockRejectedValue({ isAxiosError: true, message: 'socket hang up' });
    await expect(client().convert({ fromAsset: 'USDC', toAsset: 'XLM', amount: '2', recipientWallet: wallet })).rejects.toBeInstanceOf(LiqoApiError);
    expect(http.post).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['too many places', { amount: '1.00000001' }],
    ['an imprecise number', { amount: 0.1 + 0.2 }],
    ['an unsupported asset', { fromAsset: 'BTC' }],
    ['the same asset on both sides', { fromAsset: 'USDC', toAsset: 'USDC' }],
    ['a bad wallet', { recipientWallet: 'nope' }],
  ])('refuses %s before calling the API', async (_name, change) => {
    await expect(client().convert({ fromAsset: 'USDC', toAsset: 'XLM', amount: '2', recipientWallet: wallet, ...change } as never)).rejects.toThrow();
    expect(http.post).not.toHaveBeenCalled();
  });
});

describe('transaction state', () => {
  const read = async (data: object) => {
    http.get.mockResolvedValue({ data: { success: true, data: { id: 't1', ...data } } });
    return client().getTransaction('t1');
  };

  it('keeps amounts exact and reports delivery only when verified', async () => {
    const done = await read({ status: 'completed', state: 'completed', amount: '922337203685.4775807', actual_output: '17.5967856', tx_hash: 'h' });
    expect(done).toMatchObject({ status: 'completed', state: 'completed', amount: '922337203685.4775807', actualOutput: '17.5967856', txHash: 'h' });
  });

  it.each([
    [{ status: 'completed' }, 'verifying'],
    [{ status: 'settling', state: 'held' }, 'held'],
    [{ status: 'completed', state: 'verifying', delivery_verification: 'unverified_shared_settlement', actual_output: '1', tx_hash: 'h' }, 'verifying'],
  ])('never presents %p as delivered', async (data, state) => {
    const result = await read(data);
    expect(result).toMatchObject({ state, actualOutput: null, txHash: null });
    expect(result.status).not.toBe('completed');
  });
});

describe('held deposits', () => {
  const read = async (data: object) => {
    http.get.mockResolvedValue({ data: { success: true, data: { id: 't1', ...data } } });
    return client().getTransaction('t1');
  };

  it('reports why a deposit is held, and nothing is delivered', async () => {
    const result = await read({ status: 'settling', state: 'held', held_reason: 'wrong_amount' });
    expect(result).toMatchObject({ state: 'held', heldReason: 'wrong_amount', actualOutput: null, txHash: null });
  });

  it.each([
    [{ status: 'settling', state: 'held', held_reason: 'something else' }],
    [{ status: 'settling', state: 'held' }],
    [{ status: 'executing', state: 'processing', held_reason: 'wrong_amount' }],
  ])('gives no reason for %p', async data => {
    expect((await read(data)).heldReason).toBeNull();
  });
});

describe('error handling', () => {
  it.each([
    [429, 'RATE_LIMITED', true],
    [503, 'PROVIDER_UNAVAILABLE', true],
    [400, 'UNSUPPORTED_PAIR', false],
    [403, 'CAPABILITY_DISABLED', false],
    [400, 'VALIDATION_ERROR', false],
  ])('classifies %p %s as retryable=%p', async (status, code, retryable) => {
    http.get.mockReset();
    http.get.mockRejectedValue({ isAxiosError: true, response: { status, data: { success: false, error: { code, message: 'x' } } } });
    const error = await new Liqo('sk_test_1', { retryAttempts: 1 }).getTransaction('t').catch(e => e);
    expect(isRetryable(error)).toBe(retryable);
  });
});
