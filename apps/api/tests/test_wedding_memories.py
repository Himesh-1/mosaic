import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_wedding_functions_lifecycle_and_presets(client: AsyncClient):
    # 1. Register host and create wedding space
    reg_resp = await client.post(
        "/api/v1/auth/register",
        json={"email": "wedding_host@example.com", "password": "password1234", "display_name": "Rohan (Groom)"},
    )
    assert reg_resp.status_code == 201

    space_resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Rohan & Simran's Royal Wedding", "template": "wedding", "event_type": "wedding"},
    )
    assert space_resp.status_code == 201
    space_id = space_resp.json()["id"]

    # 2. Seed standard 5 Indian wedding functions
    seed_resp = await client.post(
        f"/api/v1/spaces/{space_id}/wedding/functions/presets",
        json={"include_standard_five": True},
    )
    assert seed_resp.status_code == 200
    functions = seed_resp.json()["functions"]
    assert len(functions) == 5
    slugs = [f["slug"] for f in functions]
    assert "haldi" in slugs
    assert "mehendi" in slugs
    assert "sangeet" in slugs
    assert "wedding" in slugs
    assert "reception" in slugs

    # 3. Create a custom function (e.g. Welcome Sundowner)
    custom_func_resp = await client.post(
        f"/api/v1/spaces/{space_id}/wedding/functions",
        json={
            "name": "Welcome Sundowner & High Tea",
            "slug": "sundowner",
            "description": "Casual evening meet and greet with drinks and high tea overlooking the lake.",
            "dress_code": "Casual Resort Chic",
            "order_index": 0,
        },
    )
    assert custom_func_resp.status_code == 200
    custom_func = custom_func_resp.json()
    assert custom_func["slug"] == "sundowner"

    # 4. List all wedding functions
    list_resp = await client.get(f"/api/v1/spaces/{space_id}/wedding/functions")
    assert list_resp.status_code == 200
    all_funcs = list_resp.json()["functions"]
    assert len(all_funcs) == 6
    assert all_funcs[0]["slug"] == "sundowner"  # order_index 0


@pytest.mark.asyncio
async def test_upload_with_wedding_function_and_reactions(client: AsyncClient):
    # 1. Register host and create space
    await client.post(
        "/api/v1/auth/register",
        json={"email": "wedding_photo_host@example.com", "password": "password1234", "display_name": "Host Kabir"},
    )
    space_resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Pooja & Kabir Wedding", "template": "wedding", "event_type": "wedding"},
    )
    space_id = space_resp.json()["id"]

    # 2. Seed wedding functions
    seed_resp = await client.post(
        f"/api/v1/spaces/{space_id}/wedding/functions/presets",
        json={"include_standard_five": True},
    )
    haldi_func = next(f for f in seed_resp.json()["functions"] if f["slug"] == "haldi")
    sangeet_func = next(f for f in seed_resp.json()["functions"] if f["slug"] == "sangeet")

    # 3. Sign upload for Haldi photo with author name and caption
    sign_resp = await client.post(
        f"/api/v1/spaces/{space_id}/uploads/sign",
        json={
            "original_name": "haldi_turmeric_splash.jpg",
            "mime_type": "image/jpeg",
            "size_bytes": 102400,
            "function_id": haldi_func["id"],
            "caption": "Pooja getting covered in yellow marigold petals!",
            "author_name": "Auntie Sunita",
            "is_photographer": False,
        },
    )
    assert sign_resp.status_code == 200
    asset_id_haldi = sign_resp.json()["asset_id"]

    # Complete upload
    complete_resp = await client.post(
        f"/api/v1/spaces/{space_id}/uploads/{asset_id_haldi}/complete",
        json={
            "function_id": haldi_func["id"],
            "caption": "Pooja getting covered in yellow marigold petals!",
            "author_name": "Auntie Sunita",
            "is_photographer": False,
        },
    )
    assert complete_resp.status_code == 200
    haldi_asset = complete_resp.json()
    assert haldi_asset["function_id"] == haldi_func["id"]
    assert haldi_asset["function_name"] == haldi_func["name"]
    assert haldi_asset["caption"] == "Pooja getting covered in yellow marigold petals!"
    assert haldi_asset["author_name"] == "Auntie Sunita"
    assert haldi_asset["is_photographer"] is False

    # 4. Sign upload for Sangeet by Official Photographer
    sign_resp_2 = await client.post(
        f"/api/v1/spaces/{space_id}/uploads/sign",
        json={
            "original_name": "sangeet_stage_performance.jpg",
            "mime_type": "image/jpeg",
            "size_bytes": 204800,
            "function_id": sangeet_func["id"],
            "caption": "Bride and Groom grand opening dance",
            "author_name": "Studio Memory Lens (Official Photographer)",
            "is_photographer": True,
        },
    )
    asset_id_sangeet = sign_resp_2.json()["asset_id"]

    await client.post(
        f"/api/v1/spaces/{space_id}/uploads/{asset_id_sangeet}/complete",
        json={
            "function_id": sangeet_func["id"],
            "is_photographer": True,
            "author_name": "Studio Memory Lens",
        },
    )

    # 5. Filter gallery assets by function
    haldi_assets_resp = await client.get(f"/api/v1/spaces/{space_id}/assets?function_id={haldi_func['id']}")
    assert haldi_assets_resp.status_code == 200
    haldi_list = haldi_assets_resp.json()["assets"]
    assert len(haldi_list) == 1
    assert haldi_list[0]["id"] == asset_id_haldi

    # Filter gallery assets by photographer
    photographer_assets_resp = await client.get(f"/api/v1/spaces/{space_id}/assets?is_photographer=true")
    assert photographer_assets_resp.status_code == 200
    photo_list = photographer_assets_resp.json()["assets"]
    assert len(photo_list) == 1
    assert photo_list[0]["id"] == asset_id_sangeet

    # 6. React to memory
    react_resp = await client.post(
        f"/api/v1/spaces/{space_id}/wedding/memories/{asset_id_haldi}/react",
        json={"emoji": "❤️"},
    )
    assert react_resp.status_code == 200
    assert react_resp.json()["reactions"]["❤️"] == 1

    # React again with another emoji
    react_resp_2 = await client.post(
        f"/api/v1/spaces/{space_id}/wedding/memories/{asset_id_haldi}/react",
        json={"emoji": "💐"},
    )
    assert react_resp_2.status_code == 200
    reactions = react_resp_2.json()["reactions"]
    assert reactions["❤️"] == 1
    assert reactions["💐"] == 1

    # 7. Moderate for Live Photo Wall
    mod_resp = await client.put(
        f"/api/v1/spaces/{space_id}/wedding/memories/{asset_id_haldi}/moderate",
        json={"is_approved_for_wall": False},
    )
    assert mod_resp.status_code == 200
    assert mod_resp.json()["is_approved_for_wall"] is False

    # Check wall_only query
    wall_resp = await client.get(f"/api/v1/spaces/{space_id}/assets?wall_only=true")
    assert wall_resp.status_code == 200
    wall_ids = [a["id"] for a in wall_resp.json()["assets"]]
    assert asset_id_haldi not in wall_ids
    assert asset_id_sangeet in wall_ids


@pytest.mark.asyncio
async def test_wedding_guestbook_wishes(client: AsyncClient):
    # 1. Setup space
    await client.post(
        "/api/v1/auth/register",
        json={"email": "guestbook_host@example.com", "password": "password1234", "display_name": "Host Rahul"},
    )
    space_resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Rahul & Priya Wedding", "template": "wedding"},
    )
    space_id = space_resp.json()["id"]

    # 2. Leave guestbook wishes
    wish1_resp = await client.post(
        f"/api/v1/spaces/{space_id}/wedding/guestbook",
        json={
            "author_name": "Sharma Family",
            "message": "Wishing Rahul and Priya a lifetime of unconditional love, laughter, and prosperity!",
        },
    )
    assert wish1_resp.status_code == 200
    wish1_id = wish1_resp.json()["id"]

    wish2_resp = await client.post(
        f"/api/v1/spaces/{space_id}/wedding/guestbook",
        json={
            "author_name": "College Buddies (IIT Bombay)",
            "message": "To the best couple in the world! Cheers to forever friendships!",
        },
    )
    assert wish2_resp.status_code == 200
    wish2_id = wish2_resp.json()["id"]

    # 3. Pin wish2
    pin_resp = await client.put(f"/api/v1/spaces/{space_id}/wedding/guestbook/{wish2_id}/pin")
    assert pin_resp.status_code == 200
    assert pin_resp.json()["is_pinned"] is True

    # 4. List wishes -> pinned wish should come first
    list_wishes_resp = await client.get(f"/api/v1/spaces/{space_id}/wedding/guestbook")
    assert list_wishes_resp.status_code == 200
    wishes = list_wishes_resp.json()["wishes"]
    assert len(wishes) == 2
    assert wishes[0]["id"] == wish2_id
    assert wishes[0]["is_pinned"] is True
    assert wishes[1]["id"] == wish1_id

    # 5. React to wish1 with ❤️ and 🙏
    react_resp = await client.post(
        f"/api/v1/spaces/{space_id}/wedding/guestbook/{wish1_id}/react",
        json={"emoji": "❤️"},
    )
    assert react_resp.status_code == 200
    assert react_resp.json()["reactions"]["❤️"] == 1

    react_resp2 = await client.post(
        f"/api/v1/spaces/{space_id}/wedding/guestbook/{wish1_id}/react",
        json={"emoji": "🙏"},
    )
    assert react_resp2.status_code == 200
    assert react_resp2.json()["reactions"]["🙏"] == 1
    assert react_resp2.json()["reactions"]["❤️"] == 1


@pytest.mark.asyncio
async def test_photographer_management_and_invites(client: AsyncClient):
    # 1. Register host and create wedding space
    await client.post(
        "/api/v1/auth/register",
        json={"email": "photo_lead_host@example.com", "password": "password1234", "display_name": "Wedding Organizer"},
    )
    space_resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Aman & Tara Grand Celebration", "template": "wedding"},
    )
    space_id = space_resp.json()["id"]

    # 2. Host creates photographer-specific invite
    invite_resp = await client.post(f"/api/v1/spaces/{space_id}/wedding/photographers/invite")
    assert invite_resp.status_code == 200
    invite_data = invite_resp.json()
    token = invite_data["token"]
    assert invite_data["role_on_join"] == "photographer"
    assert f"/spaces/{space_id}/drop?token={token}&role=photographer" in invite_data["invite_url"]

    # 3. New user joins via photographer token
    client.cookies.clear()
    join_resp = await client.post(
        f"/api/v1/invites/{token}/join",
        json={"display_name": "Studio Lens Lead", "device_label": "Pro Camera Rig"},
    )
    assert join_resp.status_code == 200

    # 4. List photographers -> new user should be listed with role 'photographer'
    list_resp = await client.get(f"/api/v1/spaces/{space_id}/wedding/photographers")
    assert list_resp.status_code == 200
    photographers = list_resp.json()["photographers"]
    assert len(photographers) == 1
    assert photographers[0]["display_name"] == "Studio Lens Lead"
    assert photographers[0]["role"] == "photographer"

    # 5. Host promotes a regular member to photographer
    # First register regular guest
    await client.post(
        "/api/v1/auth/register",
        json={"email": "second_shooter@example.com", "password": "password1234", "display_name": "Assistant Shooter"},
    )
    # Join space via public or default invite
    member_resp = await client.get(f"/api/v1/me")
    assistant_id = member_resp.json()["user"]["id"]

    # Promote assistant
    # Switch back to host session
    await client.post("/api/v1/auth/login", json={"email": "photo_lead_host@example.com", "password": "password1234"})
    # First join assistant to space
    def_invite_resp = await client.post(f"/api/v1/spaces/{space_id}/invites")
    def_token = def_invite_resp.json()["token"]

    await client.post("/api/v1/auth/login", json={"email": "second_shooter@example.com", "password": "password1234"})
    await client.post(f"/api/v1/invites/{def_token}/join", json={"display_name": "Assistant Shooter"})

    # Host promotes assistant to photographer
    await client.post("/api/v1/auth/login", json={"email": "photo_lead_host@example.com", "password": "password1234"})
    promote_resp = await client.post(f"/api/v1/spaces/{space_id}/wedding/photographers/{assistant_id}")
    assert promote_resp.status_code == 200
    assert promote_resp.json()["role"] == "photographer"

    # Verify both photographers are listed
    list_resp2 = await client.get(f"/api/v1/spaces/{space_id}/wedding/photographers")
    assert len(list_resp2.json()["photographers"]) == 2

    # Revoke role
    revoke_resp = await client.delete(f"/api/v1/spaces/{space_id}/wedding/photographers/{assistant_id}")
    assert revoke_resp.status_code == 200
    assert revoke_resp.json()["role"] == "member"


@pytest.mark.asyncio
async def test_wedding_vault_export_and_keepsake(client: AsyncClient):
    import io
    import json
    import zipfile

    # 1. Register host and create wedding space
    await client.post(
        "/api/v1/auth/register",
        json={"email": "vault_host@example.com", "password": "password1234", "display_name": "Aarav (Groom)"},
    )
    space_resp = await client.post(
        "/api/v1/spaces",
        json={"title": "Aarav & Meera Wedding", "template": "wedding", "event_type": "wedding"},
    )
    space_id = space_resp.json()["id"]

    # 2. Seed wedding functions
    seed_resp = await client.post(
        f"/api/v1/spaces/{space_id}/wedding/functions/presets",
        json={"include_standard_five": True},
    )
    haldi_func = next(f for f in seed_resp.json()["functions"] if f["slug"] == "haldi")

    # 3. Add a photo to Haldi ceremony
    sign_resp = await client.post(
        f"/api/v1/spaces/{space_id}/uploads/sign",
        json={
            "original_name": "haldi_ritual.jpg",
            "mime_type": "image/jpeg",
            "size_bytes": 45000,
            "function_id": haldi_func["id"],
            "caption": "Blessings with ubtan & flowers",
            "author_name": "Sister of Bride",
            "is_photographer": True,
        },
    )
    asset_id = sign_resp.json()["asset_id"]
    await client.post(
        f"/api/v1/spaces/{space_id}/uploads/{asset_id}/complete",
        json={"function_id": haldi_func["id"], "caption": "Blessings with ubtan & flowers"},
    )

    # 4. Add guestbook wishes
    wish_resp = await client.post(
        f"/api/v1/spaces/{space_id}/wedding/guestbook",
        json={
            "author_name": "Dadi & Dadaji",
            "message": "May your marital life be blessed with joy, prosperity, and endless love!",
            "function_id": haldi_func["id"],
        },
    )
    wish_id = wish_resp.json()["id"]
    # Pin this wish
    await client.put(f"/api/v1/spaces/{space_id}/wedding/guestbook/{wish_id}/pin")

    # 5. Export Wedding Memory Vault (.ZIP)
    export_resp = await client.get(f"/api/v1/spaces/{space_id}/wedding/vault/export")
    assert export_resp.status_code == 200
    assert "application/zip" in export_resp.headers["content-type"]
    assert "attachment;" in export_resp.headers["content-disposition"]

    # 6. Inspect ZIP contents
    zip_bytes = export_resp.content
    with zipfile.ZipFile(io.BytesIO(zip_bytes), "r") as zf:
        file_list = zf.namelist()
        assert "wedding_manifest.json" in file_list
        assert "guestbook_blessings.json" in file_list
        assert "Keepsake_Scrapbook.html" in file_list

        # Verify ceremony folder exists
        haldi_entries = [f for f in file_list if f.startswith("01_haldi/")]
        assert len(haldi_entries) >= 1

        # Read manifest
        manifest_raw = zf.read("wedding_manifest.json").decode("utf-8")
        manifest = json.loads(manifest_raw)
        assert manifest["space_title"] == "Aarav & Meera Wedding"
        assert manifest["total_photos"] == 1
        assert manifest["total_wishes"] == 1
        assert len(manifest["ceremonies"]) == 5

        # Read wishes
        wishes_raw = zf.read("guestbook_blessings.json").decode("utf-8")
        wishes_data = json.loads(wishes_raw)
        assert len(wishes_data) == 1
        assert wishes_data[0]["author_name"] == "Dadi & Dadaji"
        assert wishes_data[0]["is_pinned"] is True
        assert wishes_data[0]["function_name"] == "Haldi Ceremony"

        # Read Keepsake Scrapbook HTML
        html_content = zf.read("Keepsake_Scrapbook.html").decode("utf-8")
        assert "Aarav &amp; Meera Wedding" in html_content or "Aarav & Meera Wedding" in html_content
        assert "Dadi &amp; Dadaji" in html_content or "Dadi & Dadaji" in html_content
        assert "May your marital life be blessed" in html_content
        assert "Haldi Ceremony" in html_content


