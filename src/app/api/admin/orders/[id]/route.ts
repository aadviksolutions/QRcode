import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { withAdmin } from '@/lib/admin-api';
import { createSupabaseAdminClient } from '@/lib/supabase/admin';
import { notifyOrderStatusToCustomer } from '@/lib/whatsapp';
import type { Order, OrderStatus, Shop } from '@/types/database';

const OrderPatchSchema = z.object({
  order_status: z
    .enum([
      'placed',
      'accepted',
      'preparing',
      'ready',
      'out_for_delivery',
      'completed',
      'rejected',
      'cancelled',
    ])
    .optional(),
  rejection_reason: z.string().trim().max(300).nullable().optional(),
  status_note: z.string().trim().max(300).optional(),
  delivery_person_name: z.string().trim().max(100).nullable().optional(),
  delivery_notes: z.string().trim().max(300).nullable().optional(),
  mark_payment_paid: z.boolean().optional(),
  payment_notes: z.string().trim().max(200).optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  return withAdmin(async (adminUser) => {
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    const parsed = OrderPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid order update payload.' }, { status: 400 });
    }

    const admin = createSupabaseAdminClient();
    const { data: existingOrder } = await admin
      .from('orders')
      .select('*')
      .eq('id', id)
      .eq('shop_id', adminUser.shop_id)
      .single();

    if (!existingOrder) {
      return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
    }

    const updatePayload: Record<string, unknown> = {};
    if (parsed.data.order_status) {
      if (parsed.data.order_status === 'rejected' && !parsed.data.rejection_reason?.trim()) {
        return NextResponse.json(
          { error: 'Please provide a reason when rejecting an order.' },
          { status: 400 }
        );
      }
      updatePayload.order_status = parsed.data.order_status;
      if (parsed.data.rejection_reason !== undefined) {
        updatePayload.rejection_reason = parsed.data.rejection_reason;
      }
    }
    if (parsed.data.delivery_person_name !== undefined) {
      updatePayload.delivery_person_name = parsed.data.delivery_person_name;
    }
    if (parsed.data.delivery_notes !== undefined) {
      updatePayload.delivery_notes = parsed.data.delivery_notes;
    }
    if (parsed.data.mark_payment_paid) {
      updatePayload.payment_status = 'paid';
    }

    const { data: updatedOrder, error } = await admin
      .from('orders')
      .update(updatePayload)
      .eq('id', id)
      .eq('shop_id', adminUser.shop_id)
      .select('*')
      .single();

    if (error || !updatedOrder) {
      return NextResponse.json({ error: error?.message || 'Failed to update order.' }, { status: 400 });
    }

    if (parsed.data.order_status && parsed.data.order_status !== existingOrder.order_status) {
      await admin.from('order_status_history').insert({
        order_id: id,
        status: parsed.data.order_status,
        note:
          parsed.data.status_note ||
          parsed.data.rejection_reason ||
          `Updated by ${adminUser.full_name}`,
        changed_by: adminUser.id,
      });
    }

    if (parsed.data.mark_payment_paid && existingOrder.payment_status !== 'paid') {
      const nowIso = new Date().toISOString();
      await admin
        .from('payments')
        .update({
          status: 'paid',
          paid_at: nowIso,
          recorded_by: adminUser.id,
          notes: parsed.data.payment_notes || `Marked received by ${adminUser.full_name}`,
        })
        .eq('order_id', id);
    }

    const [shopRes, settingsRes] = await Promise.all([
      admin.from('shops').select('*').eq('id', adminUser.shop_id).single(),
      admin.from('shop_settings').select('notify_customer_on_status').eq('shop_id', adminUser.shop_id).single(),
    ]);

    if (shopRes.data && settingsRes.data?.notify_customer_on_status) {
      const shop = shopRes.data as Shop;
      const orderTyped = updatedOrder as Order;

      if (parsed.data.order_status && parsed.data.order_status !== existingOrder.order_status) {
        await notifyOrderStatusToCustomer({
          shop,
          order: orderTyped,
          status: parsed.data.order_status as OrderStatus,
        }).catch(() => null);
      } else if (parsed.data.mark_payment_paid && existingOrder.payment_status !== 'paid') {
        await notifyOrderStatusToCustomer({
          shop,
          order: orderTyped,
          status: 'payment_received',
        }).catch(() => null);
      }
    }

    return NextResponse.json({ order: updatedOrder });
  });
}
