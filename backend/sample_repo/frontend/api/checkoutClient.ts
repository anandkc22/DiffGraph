export interface CheckoutPayload {
  user_id: number;
  order_id: number;
  sku: string;
  quantity: number;
  amount: number;
  currency?: string;
}

export interface PaymentResponse {
  payment_id: number;
  order_id: number;
  amount: number;
  tax_amount: number;
  status: string;
}

export interface RefundResponse {
  payment_id: number;
  status: string;
}

export async function submitCheckout(payload: CheckoutPayload): Promise<PaymentResponse> {
  const response = await fetch("/api/checkout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(`Checkout failed: ${response.status}`);
  }
  return (await response.json()) as PaymentResponse;
}

export async function requestRefund(paymentId: number, orderId: number): Promise<RefundResponse> {
  const response = await fetch("/api/refund", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ payment_id: paymentId, order_id: orderId }),
  });

  if (!response.ok) {
    throw new Error(`Refund failed: ${response.status}`);
  }
  return (await response.json()) as RefundResponse;
}
