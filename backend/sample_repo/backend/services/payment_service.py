from decimal import Decimal, ROUND_HALF_UP
from typing import Any

from backend.models.order import Order, Payment, User


class PaymentService:
    """Handles tax calculation, payment processing, and refunds."""

    TAX_RATE = Decimal("0.0825")

    def calculate_tax(self, subtotal: Decimal) -> Decimal:
        """Calculate sales tax rounded to 2 decimal places."""
        raw_tax = subtotal * self.TAX_RATE
        return raw_tax.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

    def process_payment(
        self,
        db: Any,
        user_id: int,
        order_id: int,
        amount: Decimal,
        currency: str = "USD",
    ) -> Payment:
        """Authorize and record a payment for an order."""
        user = db.query(User).filter(User.id == user_id).first()
        if user is None:
            raise ValueError(f"User {user_id} not found")

        order = db.query(Order).filter(Order.id == order_id).first()
        if order is None:
            raise ValueError(f"Order {order_id} not found")

        tax = self.calculate_tax(amount)
        payment = Payment(
            order_id=order.id,
            amount=amount,
            tax_amount=tax,
            currency=currency,
            status="captured",
        )
        order.status = "paid"
        db.add(payment)
        db.commit()
        return payment

    def issue_refund(self, db: Any, payment_id: int, reason: str = "customer_request") -> Payment:
        """Issue a full refund for a captured payment."""
        payment = db.query(Payment).filter(Payment.id == payment_id).first()
        if payment is None:
            raise ValueError(f"Payment {payment_id} not found")

        payment.status = "refunded"
        order = db.query(Order).filter(Order.id == payment.order_id).first()
        if order is not None:
            order.status = "refunded"

        db.commit()
        return payment
