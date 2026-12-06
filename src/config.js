const portValue = process.env.PORT;
export const PORT = portValue === undefined || portValue === '' ? 3000 : Number(portValue);

if (!Number.isInteger(PORT) || PORT < 0 || PORT > 65535) {
  throw new RangeError('PORT must be an integer between 0 and 65535');
}

const paymentHoldValue = process.env.PAYMENT_HOLD_MINUTES;
export const PAYMENT_HOLD_MINUTES =
  paymentHoldValue === undefined || paymentHoldValue === ''
    ? 5
    : Number(paymentHoldValue);

if (!Number.isInteger(PAYMENT_HOLD_MINUTES) || PAYMENT_HOLD_MINUTES < 1) {
  throw new RangeError('PAYMENT_HOLD_MINUTES must be a positive whole number');
}
