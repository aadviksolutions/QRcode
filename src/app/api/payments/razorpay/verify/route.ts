import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { verifyRazorpayPaymentSignature } from '@/lib/razorpay';
import { notifyOrderStatusToCustomer } from '@/lib/whatsapp';
import type { Order, Shop } from '@/types/database';

const VerifySchema = z.object({
  orderId: z.string().uuid(),
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
});

export async function POST(request: NextRequest) {
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const parsed = VerifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid payment verification payload.' }, { status: 400 });
  }

  const { orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = parsed.data;

  const isValid = verifyRazorpayPaymentSignature({
    razorpayOrderId: razorpay_order_id,
    razorpayPaymentId: razorpay_payment_id,
    razorpaySignature: razorpay_signature,
  });

  if (!isValid) {
    return NextResponse.json({ error: 'Payment signature verification failed.' }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();

  // Prevent duplicate payment processing
  const { data: existingPaid } = await admin
    .from('payments')
    .select('id, status')
    .eq('order_id', orderId)
    .eq('status', 'paid')
    .maybeSingle();

  if (existingPaid) {
    return NextResponse.json({ verified: true, alreadyProcessed: true });
  }

  const nowIso = new Date().toISOString();

  await admin
    .from('payments')
    .update({
      status: 'paid',
      gateway_payment_id: razorpay_payment_id,
      gateway_signature: razorpay_signature,
      paid_at: nowIso,
    })
    .eq('order_id', orderId)
    .eq('gateway_order_id', razorpay_order_id);

  const { data: updatedOrder } = await admin
    .from('orders')
    .update({ payment_status: 'paid' })
    .eq('id', orderId)
    .select('*')
    .single();

  if (updatedOrder) {
    const { data: shop } = await admin
      .from('shops')
      .select('*')
      .eq('id', updatedOrder.shop_id)
      .single();

    if (shop) {
      await notifyOrderStatusToCustomer({
        shop: shop as Shop,
        order: updatedOrder as Order,
        status: 'payment_received',
      }).catch(() => null);
    }
  }

  return NextResponse.json({ verified: true });
}
