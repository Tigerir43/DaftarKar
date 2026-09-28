import { logger } from './logger';

/** An error whose message is safe (Persian, human readable) to show to the user. */
export class UserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UserError';
  }
}

/** Maps any thrown value to a user friendly Persian message, logging technical details internally. */
export function toUserMessage(err: unknown, fallback = 'عملیات انجام نشد. لطفاً دوباره تلاش کنید.'): string {
  if (err instanceof UserError) return err.message;
  const name = (err as { name?: string })?.name;
  logger.error(fallback, err);
  if (name === 'ConstraintError') return 'رکوردی با همین مشخصات از قبل وجود دارد.';
  if (name === 'QuotaExceededError') return 'فضای ذخیره‌سازی مرورگر پر شده است. لطفاً از داده‌ها پشتیبان بگیرید و موارد غیرضروری را حذف کنید.';
  if (name === 'InvalidStateError' || name === 'DatabaseClosedError' || name === 'OpenFailedError')
    return 'دسترسی به پایگاه داده ممکن نشد. صفحه را دوباره بارگذاری کنید.';
  return fallback;
}
