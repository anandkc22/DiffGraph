from typing import Any

from backend.models.order import Order


class InventoryService:
    """Manages product stock reservations and releases."""

    def __init__(self) -> None:
        self._stock: dict[str, int] = {"SKU-100": 50, "SKU-200": 20}

    def reserve_stock(self, sku: str, quantity: int) -> bool:
        """Reserve stock for a given SKU if sufficient inventory exists."""
        available = self._stock.get(sku, 0)
        if available < quantity:
            raise ValueError(f"Insufficient stock for {sku}")
        self._stock[sku] = available - quantity
        return True

    def release_stock(self, db: Any, order_id: int) -> bool:
        """Release reserved stock back to inventory when an order is refunded."""
        order = db.query(Order).filter(Order.id == order_id).first()
        if order is None:
            return False
        current = self._stock.get(order.sku, 0)
        self._stock[order.sku] = current + order.quantity
        return True
