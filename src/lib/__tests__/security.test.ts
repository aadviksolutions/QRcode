import crypto from 'crypto';
import { describe, expect, it } from 'vitest';
import { generateOrderNumber, generateSecureToken, hashToken } from '../tokens';
import { verifyRazorpayPaymentSignature, verifyRazorpayWebhookSignature } from '../razorpay';

describe('tokens & security', () => {
  it('generates unpredictable tokens and deterministic SHA-256 hashes', () => {
    const t1 = generateSecureToken();
    const t2 = generateSecureToken();
    expect(t1).not.toBe(t2);
    expect(t1.length).toBeGreaterThanOrEqual(24);
    expect(hashToken(t1)).toBe(hashToken(t1));
    expect(hashToken(t1)).not.toBe(t1);
  });

  it('generates formatted order numbers', () => {
    const orderNum = generateOrderNumber(new Date('2026-12-08T04:00:00Z'));
    expect(orderNum).toMatch(/^VG-\d{6}-[A-Z2-9]{4}$/);
  });

  it('verifies Razorpay payment and webhook HMAC-SHA256 signatures', () => {
    const secret = 'test_secret_123';
    const orderId = 'order_abc123';
    const paymentId = 'pay_xyz789';
    const sig = crypto
      .createHmac('sha256', secret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    expect(
      verifyRazorpayPaymentSignature({
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        razorpaySignature: sig,
        secret,
      })
    ).toBe(true);

    expect(
      verifyRazorpayPaymentSignature({
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        razorpaySignature: 'invalid_sig',
        secret,
      })
    ).toBe(false);

    const rawBody = JSON.stringify({ event: 'payment.captured' });
    const whSig = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
    expect(verifyRazorpayWebhookSignature(rawBody, whSig, secret)).toBe(true);
    expect(verifyRazorpayWebhookSignature(rawBody, 'bad', secret)).toBe(false);
  });
});
