import base64
import binascii
import hashlib
import hmac
import uuid

from apps.api.src.config import get_settings


_TOKEN_PREFIX = "mzt1_"


def _signing_key() -> bytes:
    settings = get_settings()
    configured = settings.TICKET_SIGNING_SECRET
    if settings.ENVIRONMENT.lower() == "production" and not configured:
        raise RuntimeError("TICKET_SIGNING_SECRET must be configured before issuing or validating tickets.")
    secret = configured or settings.SESSION_SECRET
    if len(secret) < 32:
        raise RuntimeError("The ticket signing secret must contain at least 32 characters.")
    return hmac.new(secret.encode("utf-8"), b"mosaic-ticket-credential-v1", hashlib.sha256).digest()


def create_ticket_credential(ticket_id: str) -> str:
    identifier = uuid.UUID(ticket_id).bytes
    signature = hmac.new(_signing_key(), identifier, hashlib.sha256).digest()[:16]
    encoded = base64.urlsafe_b64encode(identifier + signature).decode("ascii").rstrip("=")
    return _TOKEN_PREFIX + encoded


def parse_ticket_credential(credential: str) -> str | None:
    if not credential.startswith(_TOKEN_PREFIX):
        return None
    encoded = credential[len(_TOKEN_PREFIX) :]
    try:
        raw = base64.urlsafe_b64decode(encoded + "=" * (-len(encoded) % 4))
    except (ValueError, binascii.Error):
        return None
    if len(raw) != 32:
        return None
    identifier, supplied_signature = raw[:16], raw[16:]
    expected_signature = hmac.new(_signing_key(), identifier, hashlib.sha256).digest()[:16]
    if not hmac.compare_digest(supplied_signature, expected_signature):
        return None
    return str(uuid.UUID(bytes=identifier))
