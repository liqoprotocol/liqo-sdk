import axios from 'axios';
import { Liqo, LiqoApiError, LiqoProviderUnavailableError, LiqoUnavailableError, LiqoUnsupportedProviderError, LiqoCapabilityDisabledError } from '../index';

jest.mock('axios');

const http = { get: jest.fn(), post: jest.fn() };
(axios as jest.Mocked<typeof axios>).create = jest.fn().mockReturnValue(http as never);
(axios as jest.Mocked<typeof axios>).isAxiosError = jest.fn(
  (value: unknown) => Boolean((value as { isAxiosError?: boolean } | undefined)?.isAxiosError)
) as never;

const body = (code: string) => ({ success: false, error: { code, message: 'Unavailable', requestId: 'req_1' } });
const rejection = (code: string) => ({ isAxiosError: true, message: 'x', response: { status: 400, data: body(code) } });
const quote = () => new Liqo('sk_test').quote({ amount: 1, fromCurrency: 'NGN', toAsset: 'USDC' });

describe('unavailable errors', () => {
  beforeEach(() => jest.clearAllMocks());

  it.each([
    ['PROVIDER_UNAVAILABLE', LiqoProviderUnavailableError],
    ['UNSUPPORTED_PROVIDER', LiqoUnsupportedProviderError],
    ['CAPABILITY_DISABLED', LiqoCapabilityDisabledError],
  ])('throws a typed %s with details, without retrying', async (code, type) => {
    http.get.mockRejectedValue(rejection(code));

    const error = await quote().catch(e => e);

    expect(error).toBeInstanceOf(type);
    expect(error).toBeInstanceOf(LiqoUnavailableError);
    expect(error).toBeInstanceOf(LiqoApiError);
    expect(error).toMatchObject({ code, statusCode: 400, requestId: 'req_1', details: { code, message: 'Unavailable' } });
    expect(http.get).toHaveBeenCalledTimes(1);
  });

  it('never returns a failure body as a result, even with a 2xx status', async () => {
    http.get.mockResolvedValue({ data: body('UNSUPPORTED_PROVIDER') });
    await expect(quote()).rejects.toBeInstanceOf(LiqoUnsupportedProviderError);

    http.post.mockResolvedValue({ data: body('PROVIDER_UNAVAILABLE') });
    await expect(new Liqo('sk_test').post('/checkout/sessions', {})).rejects.toBeInstanceOf(LiqoProviderUnavailableError);
  });

  it('leaves other errors as LiqoApiError', async () => {
    http.get.mockRejectedValue(rejection('VALIDATION_ERROR'));
    const error = await quote().catch(e => e);
    expect(error).toBeInstanceOf(LiqoApiError);
    expect(error).not.toBeInstanceOf(LiqoUnavailableError);
  });
});
