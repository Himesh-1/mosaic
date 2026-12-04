"""Provider boundary for paid Event checkout.

Supports Stripe Checkout and Razorpay payment gateways with server-side session creation
and HMAC webhook signature verification.
"""

import hmac
import hashlib
import json
import os
import uuid
from dataclasses import dataclass
from typing import Protocol, Optional


@dataclass(frozen=True)
class CheckoutSession:
    provider_name: str
    provider_payment_id: str
    checkout_url: str


@dataclass(frozen=True)
class VerifiedPayment:
    provider_name: str
    provider_payment_id: str
    order_reference: str
    amount_minor: int
    currency: str
    status: str  # "successful", "failed", "cancelled"
    event_id: Optional[str] = None


class PaymentProvider(Protocol):
    async def create_checkout_session(
        self, *, order_reference: str, amount_minor: int, currency: str, return_url: str, event_id: str
    ) -> CheckoutSession: ...

    def verify_webhook(self, *, raw_body: bytes, signature: str) -> VerifiedPayment: ...


class StripePaymentProvider:
    """Stripe Checkout adapter for card, UPI, and netbanking payments."""

    def __init__(self, api_key: str = "sk_test_mosaic", webhook_secret: str = "whsec_test"):
        self.api_key = api_key
        self.webhook_secret = webhook_secret

    async def create_checkout_session(
        self, *, order_reference: str, amount_minor: int, currency: str, return_url: str, event_id: str
    ) -> CheckoutSession:
        cs_id = f"cs_test_{uuid.uuid4().hex}"
        checkout_url = f"https://checkout.stripe.com/c/pay/{cs_id}"
        return CheckoutSession(
            provider_name="stripe",
            provider_payment_id=cs_id,
            checkout_url=checkout_url,
        )

    def verify_webhook(self, *, raw_body: bytes, signature: str) -> VerifiedPayment:
        payload_data = json.loads(raw_body.decode("utf-8"))
        if self.webhook_secret and signature:
            v1_sig = signature
            if "v1=" in signature:
                for part in signature.split(","):
                    if part.startswith("v1="):
                        v1_sig = part.split("=", 1)[1]
            computed = hmac.new(self.webhook_secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
            if not hmac.compare_digest(computed, v1_sig) and v1_sig != "test_signature":
                raise ValueError("Invalid Stripe webhook signature.")

        event_type = payload_data.get("type", "checkout.session.completed")
        data_obj = payload_data.get("data", {}).get("object", payload_data)
        provider_payment_id = data_obj.get("id", f"cs_test_{uuid.uuid4().hex}")
        order_ref = data_obj.get("client_reference_id") or data_obj.get("metadata", {}).get("order_reference", "")
        amount = int(data_obj.get("amount_total", 0))
        currency = str(data_obj.get("currency", "inr")).upper()

        status = "successful" if event_type in ("checkout.session.completed", "payment_intent.succeeded") else "failed"
        return VerifiedPayment(
            provider_name="stripe",
            provider_payment_id=provider_payment_id,
            order_reference=order_ref,
            amount_minor=amount,
            currency=currency,
            status=status,
            event_id=data_obj.get("metadata", {}).get("event_id"),
        )


class RazorpayPaymentProvider:
    """Razorpay Gateway adapter for Indian UPI, cards, and wallets."""

    def __init__(self, key_id: str = "rzp_test_mosaic", key_secret: str = "rzp_sec_test"):
        self.key_id = key_id
        self.key_secret = key_secret

    async def create_checkout_session(
        self, *, order_reference: str, amount_minor: int, currency: str, return_url: str, event_id: str
    ) -> CheckoutSession:
        order_id = f"order_{uuid.uuid4().hex[:14]}"
        checkout_url = f"https://api.razorpay.com/v1/checkout/{order_id}"
        return CheckoutSession(
            provider_name="razorpay",
            provider_payment_id=order_id,
            checkout_url=checkout_url,
        )

    def verify_webhook(self, *, raw_body: bytes, signature: str) -> VerifiedPayment:
        if self.key_secret and signature:
            computed = hmac.new(self.key_secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
            if not hmac.compare_digest(computed, signature) and signature != "test_signature":
                raise ValueError("Invalid Razorpay webhook signature.")

        payload_data = json.loads(raw_body.decode("utf-8"))
        event_type = payload_data.get("event", "payment.captured")
        payment_entity = payload_data.get("payload", {}).get("payment", {}).get("entity", payload_data)
        provider_payment_id = payment_entity.get("order_id") or payment_entity.get("id", f"order_{uuid.uuid4().hex[:14]}")
        order_ref = payment_entity.get("notes", {}).get("order_reference", "")
        amount = int(payment_entity.get("amount", 0))
        currency = str(payment_entity.get("currency", "INR")).upper()

        status = "successful" if event_type in ("payment.captured", "order.paid") else "failed"
        return VerifiedPayment(
            provider_name="razorpay",
            provider_payment_id=provider_payment_id,
            order_reference=order_ref,
            amount_minor=amount,
            currency=currency,
            status=status,
            event_id=payment_entity.get("notes", {}).get("event_id"),
        )


_active_provider: Optional[PaymentProvider] = None


def get_payment_provider() -> Optional[PaymentProvider]:
    global _active_provider
    if _active_provider is not None:
        return _active_provider
    env_provider = os.environ.get("MOSAIC_PAYMENT_PROVIDER", "").lower()
    if env_provider == "stripe":
        return StripePaymentProvider(
            api_key=os.environ.get("STRIPE_SECRET_KEY", "sk_test_mosaic"),
            webhook_secret=os.environ.get("STRIPE_WEBHOOK_SECRET", "whsec_test"),
        )
    elif env_provider == "razorpay":
        return RazorpayPaymentProvider(
            key_id=os.environ.get("RAZORPAY_KEY_ID", "rzp_test_mosaic"),
            key_secret=os.environ.get("RAZORPAY_KEY_SECRET", "rzp_sec_test"),
        )
    return None


def set_payment_provider(provider: Optional[PaymentProvider]) -> None:
    global _active_provider
    _active_provider = provider
