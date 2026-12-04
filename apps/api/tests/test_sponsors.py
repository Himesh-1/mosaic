import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_sponsor_booths_perks_and_lead_capture(client: AsyncClient):
    # 1. Register Host and create space
    host_resp = await client.post(
        "/api/v1/auth/register",
        json={"email": "sponsor_host@example.com", "password": "password1234", "display_name": "Sponsor Host"},
    )
    assert host_resp.status_code == 201
    host_id = host_resp.json()["user"]["id"]

    space_resp = await client.post("/api/v1/spaces", json={"title": "Tech Summit 2026"})
    assert space_resp.status_code == 201
    space_id = space_resp.json()["id"]

    # Create invite token
    invite_resp = await client.post(
        f"/api/v1/spaces/{space_id}/invites",
        json={"mode": "link", "max_uses": 10, "expires_in_hours": 24},
    )
    assert invite_resp.status_code == 201
    token = invite_resp.json()["token"]

    # 2. Register Attendee and join space via invite
    att_resp = await client.post(
        "/api/v1/auth/register",
        json={"email": "hacker_jane@example.com", "password": "password1234", "display_name": "Jane Hacker"},
    )
    assert att_resp.status_code == 201
    att_id = att_resp.json()["user"]["id"]

    join_resp = await client.post(
        f"/api/v1/invites/{token}/join",
        json={"display_name": "Jane Hacker", "device_label": "Jane's Laptop"},
    )
    assert join_resp.status_code == 200

    # 3. Host logs in and creates Sponsor Booth
    await client.post(
        "/api/v1/auth/login",
        json={"email": "sponsor_host@example.com", "password": "password1234"},
    )

    create_booth_resp = await client.post(
        f"/api/v1/spaces/{space_id}/sponsors",
        json={
            "name": "CloudNova Systems",
            "tier": "title",
            "logo_emoji": "⚡",
            "tagline": "Next-Gen Edge Cloud & Vector Compute",
            "description": "Stop by Booth #A1 for exclusive hacker perks and on-site interviews!",
            "website_url": "https://cloudnova.example.com",
            "booth_location": "Booth #A1 - Main Exhibition Hall",
            "perks": [
                {
                    "title": "$100 Cloud Compute Credits",
                    "code": "NOVAMOSAIC26",
                    "link": "https://cloudnova.example.com/redeem",
                    "description": "Instant trial credit for all hackathon attendees.",
                },
                {
                    "title": "Exclusive Mechanical Keycap Set",
                    "description": "Claim voucher and show QR at our booth to collect.",
                },
            ],
        },
    )
    assert create_booth_resp.status_code == 201
    booth = create_booth_resp.json()
    booth_id = booth["id"]
    content = booth["content"]
    assert content["name"] == "CloudNova Systems"
    assert content["tier"] == "title"
    assert len(content["perks"]) == 2
    perk1_id = content["perks"][0]["id"]

    # 4. Attendee logs in and lists sponsor booths
    await client.post(
        "/api/v1/auth/login",
        json={"email": "hacker_jane@example.com", "password": "password1234"},
    )

    list_resp = await client.get(f"/api/v1/spaces/{space_id}/sponsors")
    assert list_resp.status_code == 200
    booths = list_resp.json()
    assert len(booths) >= 1
    assert any(b["id"] == booth_id for b in booths)

    # 5. Attendee claims Perk 1
    claim_resp = await client.post(
        f"/api/v1/spaces/{space_id}/sponsors/{booth_id}/claim-perk",
        json={"perk_id": perk1_id},
    )
    assert claim_resp.status_code == 200
    claimed_perks = claim_resp.json()["content"]["perks"]
    assert att_id in claimed_perks[0]["claimed_by"]

    # 6. Attendee drops contact / resume to sponsor booth
    drop_resp = await client.post(
        f"/api/v1/spaces/{space_id}/sponsors/{booth_id}/drop-contact",
        json={
            "display_name": "Jane Hacker",
            "email": "hacker_jane@example.com",
            "linkedin_url": "https://linkedin.com/in/janehacker",
            "github_url": "https://github.com/janehacker",
            "note": "Looking for Cloud Infra / Distributed Systems internships!",
        },
    )
    assert drop_resp.status_code == 200
    leads = drop_resp.json()["content"]["leads"]
    assert len(leads) == 1
    assert leads[0]["user_id"] == att_id
    assert leads[0]["email"] == "hacker_jane@example.com"
    assert "Cloud Infra" in leads[0]["note"]

    # 7. Attendee tries to export leads -> Should be forbidden (403)
    att_export_resp = await client.get(f"/api/v1/spaces/{space_id}/sponsors/{booth_id}/leads")
    assert att_export_resp.status_code == 403

    # 8. Host logs in and exports leads -> 200 OK
    await client.post(
        "/api/v1/auth/login",
        json={"email": "sponsor_host@example.com", "password": "password1234"},
    )
    host_export_resp = await client.get(f"/api/v1/spaces/{space_id}/sponsors/{booth_id}/leads")
    assert host_export_resp.status_code == 200
    export_data = host_export_resp.json()
    assert export_data["booth_id"] == booth_id
    assert export_data["total_count"] == 1
    assert export_data["leads"][0]["email"] == "hacker_jane@example.com"

    # 9. Host deletes sponsor booth
    del_resp = await client.delete(f"/api/v1/spaces/{space_id}/sponsors/{booth_id}")
    assert del_resp.status_code == 204

    # Verify booth is no longer listed
    list_after_resp = await client.get(f"/api/v1/spaces/{space_id}/sponsors")
    assert not any(b["id"] == booth_id for b in list_after_resp.json())
