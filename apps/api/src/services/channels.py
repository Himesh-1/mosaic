from typing import List
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from apps.api.src.models.channel import Channel
from apps.api.src.models.space import Space


async def seed_space_channels(db: AsyncSession, space: Space) -> List[Channel]:
    """
    Seeds initial default channels based on space_type.
    - Event Spaces: #announcements (type='announcement'), #general, #team-formation, #resources
    - Team Spaces: #team-chat
    - Personal / Community Spaces: #general
    """
    # Check if channels already exist for this space
    existing = await db.execute(select(Channel.id).where(Channel.space_id == space.id))
    if existing.scalars().first():
        return []

    channels: List[Channel] = []
    if space.space_type == "event":
        channels = [
            Channel(
                space_id=space.id,
                name="announcements",
                type="announcement",
                topic="Event announcements and official updates",
                position=0,
            ),
            Channel(
                space_id=space.id,
                name="general",
                type="chat",
                topic="General discussion and questions",
                position=1,
            ),
            Channel(
                space_id=space.id,
                name="team-formation",
                type="chat",
                topic="Find teammates and pitch projects",
                position=2,
            ),
            Channel(
                space_id=space.id,
                name="resources",
                type="chat",
                topic="Helpful resources, documentation, and links",
                position=3,
            ),
            Channel(
                space_id=space.id,
                name="voice-lounge",
                type="voice",
                topic="Drop-in community voice lounge with live speaker rings & stage",
                position=4,
            ),
        ]
    elif space.space_type == "team":
        channels = [
            Channel(
                space_id=space.id,
                name="team-chat",
                type="chat",
                topic="Team coordination and scratchpad",
                position=0,
            ),
            Channel(
                space_id=space.id,
                name="team-voice",
                type="voice",
                topic="Drop-in team collaboration voice room",
                position=1,
            ),
        ]
    else:
        channels = [
            Channel(
                space_id=space.id,
                name="general",
                type="chat",
                topic="General space chat",
                position=0,
            ),
            Channel(
                space_id=space.id,
                name="voice-room",
                type="voice",
                topic="Drop-in group voice room",
                position=1,
            ),
        ]

    for ch in channels:
        db.add(ch)
    await db.flush()
    return channels
