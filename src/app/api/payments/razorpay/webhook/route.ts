import { NextRequest, NextResponse } from 'next/server';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { isSupabaseAdminConfigured } from '@/lib/supabase/config';
import { verifyRazorpayWebhookSignature } from '@/lib/razorpay';

export async function POST(request: NextRequest) {
  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json({ error: 'Database not configured.' }, { status: 503 });
  }

  const rawBody = await request.text();
  const signature = request.headers.get('x-razorpay-signature') || '';

  if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
    return NextResponse.json({ error: 'Invalid webhook signature.' }, { status: 400 });
  }

  const payload = JSON.parse(rawBody) as {
    event: string;
    payload?: {
      payment?: {
        entity?: {
          id?: string;
          order_id?: string;
          status?: string;
        };
      };
    };
  };

  const eventId =
    request.headers.get('x-razorpay-event-id') ||
    `${payload.event}:${payload.payload?.payment?.entity?.id || Date.now()}`;

  const admin = createSupabaseAdminClient();

  // Deduplicate webhook events
  const { error: insertErr } = await admin.from('payment_webhook_events').insert({
    gateway: 'razorpay',
    event_id: eventId,
    event_type: payload.event,
    payload,
    processed: false,
  });

  if (insertErr) {
    // Already received
    return NextResponse.json({ received: true, duplicate: true });
  }

  const paymentEntity = payload.payload?.payment?.entity;
  if (paymentEntity?.order_id) {
    if (payload.event === 'payment.captured') {
      const { data: paymentRow } = await admin
        .from('payments')
        .update({
          status: 'paid',
          gateway_payment_id: paymentEntity.id ?? null,
          paid_at: new Date().toISOString(),
        })
        .eq('gateway_order_id', paymentEntity.order_id)
        .select('order_id')
        .maybeSingle();

      if (paymentRow?.order_id) {
        await admin
          .from('orders')
          .update({ payment_status: 'paid' })
          .eq('id', paymentRow.order_id);
      }
    } else if (payload.event === 'payment.failed') {
      const { data: paymentRow } = await admin
        .from('payments')
        .update({
          status: 'failed',
          gateway_payment_id: paymentEntity.id ?? null,
        })
        .eq('gateway_order_id', paymentEntity.order_id)
        .select('order_id')
        .maybeSingle();

      if (paymentRow?.order_id) {
        await admin
          .from('orders')
          .update({ payment_status: 'failed' })
          .eq('id', paymentRow.order_id);
      }
    }
  }

  await admin
    .from('payment_webhook_events')
    .update({ processed: true })
    .eq('event_id', eventId);

  return NextResponse.json({ received: true });
}
