from typing import Any
from fastapi import APIRouter, HTTPException

from backend.models.order import Order, Payment
from backend.services.payment_service import PaymentService

router = APIRouter(prefix="/api", tags=["invoices"])
payment_service = PaymentService()


@router.get("/invoices/{order_id}")
def get_invoice(order_id: int, db: Any = None) -> dict[str, Any]:
    """Fetch invoice summary for a given order and its payment."""
    order = db.query(Order).filter(Order.id == order_id).first()
    if order is None:
        raise HTTPException(status_code=404, detail="Order not found")

    payment = db.query(Payment).filter(Payment.order_id == order.id).first()
    if payment is None:
        raise HTTPException(status_code=404, detail="Payment not found")

    recomputed_tax = payment_service.calculate_tax(payment.amount)
    return {
        "order_id": order.id,
        "sku": order.sku,
        "quantity": order.quantity,
        "amount": float(payment.amount),
        "tax_amount": float(recomputed_tax),
        "currency": payment.currency,
        "status": payment.status,
    }
