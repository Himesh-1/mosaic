import logging
from abc import ABC, abstractmethod
from typing import Dict, Any, Optional

logger = logging.getLogger("mosaic.email")


class EmailService(ABC):
    @abstractmethod
    async def send_password_reset(self, to_email: str, reset_token: str, display_name: str) -> bool:
        pass

    @abstractmethod
    async def send_verification(self, to_email: str, verification_token: str, display_name: str) -> bool:
        pass


class ConsoleEmailService(EmailService):
    """
    Development & Testing email service provider.
    Logs email actions cleanly to console without requiring external SMTP/SendGrid.
    Maintains in-memory record of the last sent token for automated testing.
    """
    def __init__(self):
        self.last_sent: Optional[Dict[str, Any]] = None

    async def send_password_reset(self, to_email: str, reset_token: str, display_name: str) -> bool:
        logger.info(
            f"[DEV EMAIL] Password reset requested for {to_email} ({display_name}). "
            f"Reset Token: {reset_token}"
        )
        self.last_sent = {
            "type": "password_reset",
            "to_email": to_email,
            "token": reset_token,
            "display_name": display_name,
        }
        return True

    async def send_verification(self, to_email: str, verification_token: str, display_name: str) -> bool:
        logger.info(
            f"[DEV EMAIL] Email verification requested for {to_email} ({display_name}). "
            f"Verification Token: {verification_token}"
        )
        self.last_sent = {
            "type": "verification",
            "to_email": to_email,
            "token": verification_token,
            "display_name": display_name,
        }
        return True


email_service = ConsoleEmailService()
