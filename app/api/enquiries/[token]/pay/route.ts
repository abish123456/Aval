// POST /api/enquiries/[token]/pay — Create a Razorpay order for this enquiry
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { hasEnquiryAccess } from "@/src/server/enquiry/access";
import { confirmEnquiryPayment } from "@/src/server/enquiry/service";

// Simulated payments are for local testing only. They need an explicit opt-in
// and are refused in production no matter what.
function simulationAllowed(): boolean {
  return process.env.PAYMENTS_SIMULATE === "true" && process.env.NODE_ENV !== "production";
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await params;

    if (!hasEnquiryAccess(req, token)) {
      return NextResponse.json({ error: "Verification required" }, { status: 401 });
    }

    const enquiry = await prisma.enquiry.findUnique({ where: { token } });
    if (!enquiry) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }
    if (enquiry.paymentStatus === "PAID") {
      return NextResponse.json({ error: "This order is already paid" }, { status: 400 });
    }
    if (enquiry.status === "CANCELLED") {
      return NextResponse.json({ error: "This order is cancelled" }, { status: 400 });
    }

    if (simulationAllowed()) {
      const updated = await prisma.enquiry.update({
        where: { token },
        data: {
          paymentStatus: "PAID",
          status: enquiry.status === "ENQUIRY" ? "CONFIRMED" : enquiry.status,
          razorpayPaymentId: "pay_simulated_" + Date.now(),
        },
      });
      return NextResponse.json({
        simulated: true,
        success: true,
        status: updated.status,
        message: "Test payment recorded (PAYMENTS_SIMULATE is on).",
      });
    }

    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret || keyId.includes("placeholder") || keySecret.includes("placeholder")) {
      console.error("[POST pay] Razorpay keys are not configured");
      return NextResponse.json(
        { error: "Online payment is temporarily unavailable. Please message us in the chat." },
        { status: 503 }
      );
    }

    const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
    const rzpHeaders = { "Content-Type": "application/json", Authorization: `Basic ${auth}` };
    const checkoutPayload = (razorpayOrderId: string) => ({
      razorpayOrderId,
      amountPaise: enquiry.totalPaise,
      currency: "INR",
      keyId,
      customerName: enquiry.customerName,
      customerPhone: enquiry.customerPhone,
    });
    const gatewayError = () =>
      NextResponse.json(
        { error: "Payment gateway error. Please try again in a few minutes." },
        { status: 502 }
      );

    // Never replace an order id the customer may already be paying against: a
    // payment for an overwritten id can no longer be matched (the customer is
    // charged, the order stays unpaid). So reuse the stored Razorpay order.
    const existingId = enquiry.razorpayOrderId;
    if (existingId) {
      let found: Response;
      try {
        found = await fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(existingId)}`, {
          headers: rzpHeaders,
        });
      } catch (err) {
        console.error("[Razorpay fetch order error]", err);
        return gatewayError();
      }

      if (found.ok) {
        const existing = (await found.json()) as {
          id: string;
          amount: number;
          amount_paid?: number;
          currency?: string;
          status?: string;
        };

        // Already paid at Razorpay but not recorded here (e.g. the callback and
        // webhook were both missed): record it now instead of charging twice.
        if (existing.status === "paid" || (existing.amount_paid ?? 0) > 0) {
          const paysRes = await fetch(
            `https://api.razorpay.com/v1/orders/${encodeURIComponent(existingId)}/payments`,
            { headers: rzpHeaders }
          ).catch(() => null);
          const pays = paysRes?.ok
            ? ((await paysRes.json()) as { items?: { id: string; amount: number; status: string }[] })
            : null;
          const captured = pays?.items?.find((p) => p.status === "captured");
          if (!captured) return gatewayError();
          const result = await confirmEnquiryPayment({
            razorpayOrderId: existingId,
            razorpayPaymentId: captured.id,
            amountPaise: captured.amount,
          });
          if (result === "CONFIRMED" || result === "ALREADY_PAID") {
            return NextResponse.json({ alreadyPaid: true, success: true });
          }
          return NextResponse.json(
            { error: "We received a payment for this order that needs a manual check. Please message us in the chat." },
            { status: 409 }
          );
        }

        if (existing.amount === enquiry.totalPaise && (existing.currency ?? "INR") === "INR") {
          return NextResponse.json(checkoutPayload(existingId));
        }
        // Amount no longer matches the order total: fall through and replace it.
      } else if (found.status !== 400 && found.status !== 404) {
        // Gateway trouble: do not guess. Creating a new order here is how an
        // in-flight payment would be orphaned.
        console.error("[Razorpay fetch order error]", found.status, await found.text());
        return gatewayError();
      }
      // 400/404: Razorpay does not know this id (e.g. keys changed) — replace it.
    }

    const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: rzpHeaders,
      body: JSON.stringify({
        amount: enquiry.totalPaise,
        currency: "INR",
        receipt: `aval_${token}`,
        notes: { enquiryToken: token },
      }),
    });

    if (!rzpRes.ok) {
      console.error("[Razorpay create order error]", await rzpRes.text());
      return gatewayError();
    }

    const rzpOrder = (await rzpRes.json()) as { id: string };

    // Claim the slot only if it still holds what we saw. Parallel clicks race
    // here: the loser's order is simply never shown to the customer.
    const claimed = await prisma.enquiry.updateMany({
      where: { token, razorpayOrderId: existingId ?? null },
      data: { razorpayOrderId: rzpOrder.id },
    });
    if (claimed.count === 0) {
      const current = await prisma.enquiry.findUnique({ where: { token }, select: { razorpayOrderId: true } });
      if (current?.razorpayOrderId) return NextResponse.json(checkoutPayload(current.razorpayOrderId));
      return gatewayError();
    }

    return NextResponse.json(checkoutPayload(rzpOrder.id));
  } catch (err) {
    console.error("[POST pay]", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
