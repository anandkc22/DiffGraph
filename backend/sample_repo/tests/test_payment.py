from decimal import Decimal
from unittest.mock import MagicMock

from backend.models.order import Order, User
from backend.services.payment_service import PaymentService


def test_calculate_tax():
    service = PaymentService()
    tax = service.calculate_tax(Decimal("100.00"))
    assert tax == Decimal("8.25")


def test_process_payment():
    service = PaymentService()
    mock_db = MagicMock()
    mock_user = User(id=1, email="buyer@example.com", full_name="Buyer")
    mock_order = Order(id=10, user_id=1, sku="SKU-100", quantity=1)
    mock_db.query.return_value.filter.return_value.first.side_effect = [
        mock_user,
        mock_order,
    ]

    payment = service.process_payment(
        db=mock_db,
        user_id=1,
        order_id=10,
        amount=Decimal("100.00"),
    )
    assert payment.amount == Decimal("100.00")
    assert payment.tax_amount == Decimal("8.25")
    assert payment.status == "captured"
