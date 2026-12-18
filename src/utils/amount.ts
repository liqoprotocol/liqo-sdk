import { LiqoSdkError } from './request';

/** Amounts are decimal strings with at most seven places, never floating point. */
export function toAmount(value: string | number): string {
  const text = typeof value === 'number' ? numberText(value) : value.trim();
  if (!/^\d{1,12}(\.\d{1,7})?$/.test(text) || /^[0.]+$/.test(text)) {
    throw new LiqoSdkError('amount must be a positive decimal string with at most 7 places');
  }
  return text;
}

/** A number is accepted only where it cannot have lost precision. */
function numberText(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '';
  const text = value.toFixed(7);
  const significant = text.replace('.', '').replace(/^0+/, '').replace(/0+$/, '').length;
  return Number(text) === value && significant <= 15 ? text : '';
}
