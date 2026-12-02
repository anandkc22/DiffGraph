import React, { useState } from "react";
import { PaymentResponse, submitCheckout } from "../api/checkoutClient";

interface CheckoutFormProps {
  userId: number;
  orderId: number;
  sku: string;
  quantity: number;
  amount: number;
}

export function CheckoutForm({
  userId,
  orderId,
  sku,
  quantity,
  amount,
}: CheckoutFormProps): React.ReactElement {
  const [receipt, setReceipt] = useState<PaymentResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setError(null);
    try {
      const result = await submitCheckout({
        user_id: userId,
        order_id: orderId,
        sku,
        quantity,
        amount,
      });
      setReceipt(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <h2>Checkout</h2>
      <p>Amount: ${amount.toFixed(2)}</p>
      <button type="submit">Pay Now</button>
      {receipt && <p>Paid {receipt.amount} (Tax: {receipt.tax_amount})</p>}
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
