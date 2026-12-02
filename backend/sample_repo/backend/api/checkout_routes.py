from decimal import Decimal
from typing import Any
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from backend.services.inventory_service import InventoryService
from backend.services.payment_service import PaymentService

router = APIRouter(prefix="/api", tags=["checkout"])
payment_service = PaymentService()
inventory_service = InventoryService()


class CheckoutRequest(BaseModel):
    user_id: int
    order_id: int
    sku: str
    quantity: int
    amount: Decimal
    currency: str = "USD"


class RefundRequest(BaseModel):
    payment_id: int
    order_id: int
    reason: str = "customer_request"


@router.post("/checkout")
def checkout_endpoint(payload: CheckoutRequest, db: Any = None) -> dict[str, Any]:
    """Reserve inventory and process customer payment."""
    try:
        inventory_service.reserve_stock(payload.sku, payload.quantity)
        payment = payment_service.process_payment(
            db=db,
            user_id=payload.user_id,
            order_id=payload.order_id,
            amount=payload.amount,
            currency=payload.currency,
        )
        return {
            "payment_id": payment.id,
            "order_id": payment.order_id,
            "amount": float(payment.amount),
            "tax_amount": float(payment.tax_amount),
            "status": payment.status,
        }
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/refund")
def refund_endpoint(payload: RefundRequest, db: Any = None) -> dict[str, Any]:
    """Refund a payment and release reserved inventory."""
    try:
        payment = payment_service.issue_refund(
            db=db,
            payment_id=payload.payment_id,
            reason=payload.reason,
        )
        inventory_service.release_stock(db=db, order_id=payload.order_id)
        return {
            "payment_id": payment.id,
            "status": payment.status,
        }
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
