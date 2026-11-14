import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export async function POST(req: NextRequest) {
  try {
    // 1. Authenticate admin
    const supabase = await createServerSupabaseClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "You must be logged in." },
        { status: 401 }
      );
    }

    // 2. Verify admin using the admins table
    const { data: admin, error: adminError } = await supabaseAdmin
      .from("admins")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle();

    if (adminError || !admin) {
      return NextResponse.json(
        { error: "Unauthorized." },
        { status: 403 }
      );
    }

    // 3. Read request
    const {
      orderId,
      flutterwaveReference,
      flutterwaveTransferId,
    } = await req.json();

    if (
      !orderId ||
      typeof flutterwaveReference !== "string" ||
      !flutterwaveReference.trim()
    ) {
      return NextResponse.json(
        {
          error: "Order ID and Flutterwave reference are required.",
        },
        { status: 400 }
      );
    }

    const reference = flutterwaveReference.trim();
    const transferId =
      typeof flutterwaveTransferId === "string"
        ? flutterwaveTransferId.trim() || null
        : null;

    if (reference.length > 200) {
      return NextResponse.json(
        { error: "Invalid Flutterwave reference." },
        { status: 400 }
      );
    }

    // 4. Verify order
    const { data: order, error: orderError } = await supabaseAdmin
      .from("orders")
      .select("id, rider_id, rider_amount, status")
      .eq("id", orderId)
      .maybeSingle();

    if (orderError || !order) {
      return NextResponse.json(
        { error: "Order not found." },
        { status: 404 }
      );
    }

    if (order.status !== "delivered") {
      return NextResponse.json(
        { error: "Only delivered orders can be paid." },
        { status: 400 }
      );
    }

    if (!order.rider_id) {
      return NextResponse.json(
        { error: "No rider is assigned to this order." },
        { status: 400 }
      );
    }

    // 5. Find payout record
    const { data: payout, error: payoutError } = await supabaseAdmin
      .from("rider_payouts")
      .select("*")
      .eq("order_id", order.id)
      .maybeSingle();

    if (payoutError || !payout) {
      return NextResponse.json(
        { error: "Rider payout record not found." },
        { status: 404 }
      );
    }

    // 6. Verify payout belongs to this order and rider
    if (payout.rider_id !== order.rider_id) {
      return NextResponse.json(
        { error: "Payout rider does not match the order." },
        { status: 400 }
      );
    }

    const amount = Number(order.rider_amount);

    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      Number(payout.amount) !== amount
    ) {
      return NextResponse.json(
        { error: "Payout amount does not match the order." },
        { status: 400 }
      );
    }

    // 7. Prevent duplicate payment recording
    if (payout.status === "paid") {
      return NextResponse.json(
        { error: "This rider payout has already been recorded as paid." },
        { status: 409 }
      );
    }

    // Do not manually mark an old automatic transfer as paid
    // without first checking its actual Flutterwave status.
    if (payout.status === "processing") {
      return NextResponse.json(
        {
          error:
            "This payout has an existing processing transfer. Verify it in Flutterwave before proceeding.",
        },
        { status: 409 }
      );
    }

    if (!["pending", "failed"].includes(payout.status)) {
      return NextResponse.json(
        { error: "This payout cannot be updated." },
        { status: 400 }
      );
    }

    // 8. Record the manual payment
    const { data: updatedPayout, error: updateError } =
      await supabaseAdmin
        .from("rider_payouts")
        .update({
          flutterwave_reference: reference,
          flutterwave_transfer_id: transferId,
          status: "paid",
          failure_reason: null,
          next_attempt_at: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", payout.id)
        .eq("status", payout.status)
        .select()
        .maybeSingle();

    if (updateError || !updatedPayout) {
      console.error("Manual payout recording failed:", updateError);

      return NextResponse.json(
        {
          error:
            "Could not record payment. The payout may have been updated already.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Manual rider payment recorded successfully.",
      payout: updatedPayout,
    });
  } catch (error) {
    console.error("Manual rider payout error:", error);

    return NextResponse.json(
      { error: "Internal Server Error." },
      { status: 500 }
    );
  }
}