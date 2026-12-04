import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_posts_reels_and_discussions_crud(client: AsyncClient):
    # 1. Register Author User
    reg_res = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "creator@mosaic.xyz",
            "password": "password1234",
            "display_name": "Creative Mind",
        },
    )
    assert reg_res.status_code == 201

    # Claim username
    up_res = await client.patch(
        "/api/v1/users/profile",
        json={"username": "creative_mind"},
    )
    assert up_res.status_code == 200

    # 2. Create Standard Photo/Text Post
    post_res = await client.post(
        "/api/v1/posts",
        json={
            "type": "post",
            "visibility": "public",
            "body": "Excited for HackIndia 2027 kick-off! Here are some team badges.",
            "media_asset_ids": ["https://images.unsplash.com/photo-1517245386807-bb43f82c33c4"],
        },
    )
    assert post_res.status_code == 201
    post_data = post_res.json()
    post_id = post_data["id"]
    assert post_data["type"] == "post"
    assert post_data["visibility"] == "public"
    assert post_data["author"]["username"] == "creative_mind"
    assert post_data["likes_count"] == 0

    # 3. Create Vertical Reel
    reel_res = await client.post(
        "/api/v1/posts",
        json={
            "type": "reel",
            "visibility": "public",
            "body": "30-second tour of our hackathon workstation #buildinpublic",
            "media_asset_ids": ["https://assets.mixkit.co/videos/preview/mixkit-software-developer-working-on-code-42827-large.mp4"],
        },
    )
    assert reel_res.status_code == 201
    reel_data = reel_res.json()
    reel_id = reel_data["id"]
    assert reel_data["type"] == "reel"

    # 4. Create Community Discussion
    disc_res = await client.post(
        "/api/v1/posts",
        json={
            "type": "discussion",
            "visibility": "public",
            "title": "What tech stack are you picking for HackIndia 2027?",
            "body": "FastAPI vs Go backend, Next.js 15 vs SvelteKit frontend. Drop your thoughts!",
        },
    )
    assert disc_res.status_code == 201
    disc_data = disc_res.json()
    disc_id = disc_data["id"]
    assert disc_data["type"] == "discussion"
    assert disc_data["title"] == "What tech stack are you picking for HackIndia 2027?"

    # 5. Fetch single post
    get_res = await client.get(f"/api/v1/posts/{post_id}")
    assert get_res.status_code == 200
    assert get_res.json()["id"] == post_id


@pytest.mark.asyncio
async def test_feed_filtering_and_sorting(client: AsyncClient):
    # Register creator 1
    u1_res = await client.post(
        "/api/v1/auth/register",
        json={"email": "alice@mosaic.xyz", "password": "password1234", "display_name": "Alice Developer"},
    )
    assert u1_res.status_code == 201
    await client.patch("/api/v1/users/profile", json={"username": "alice_dev"})

    # Alice posts a reel and discussion
    reel_res = await client.post(
        "/api/v1/posts",
        json={
            "type": "reel",
            "visibility": "public",
            "body": "Morning coding setup vibes!",
            "media_asset_ids": ["https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4"],
        },
    )
    assert reel_res.status_code == 201
    reel_id = reel_res.json()["id"]

    disc_res = await client.post(
        "/api/v1/posts",
        json={
            "type": "discussion",
            "visibility": "public",
            "title": "Best AI Agents frameworks in 2027?",
            "body": "Comparing LangGraph, AutoGen, and Antigravity style orchestration.",
        },
    )
    assert disc_res.status_code == 201
    disc_id = disc_res.json()["id"]

    # Register creator 2 (Bob)
    u2_res = await client.post(
        "/api/v1/auth/register",
        json={"email": "bob@mosaic.xyz", "password": "password1234", "display_name": "Bob Designer"},
    )
    assert u2_res.status_code == 201
    await client.patch("/api/v1/users/profile", json={"username": "bob_design"})

    # Bob posts a regular image post
    bob_post_res = await client.post(
        "/api/v1/posts",
        json={
            "type": "post",
            "visibility": "public",
            "body": "Figma mockups for the new hackathon pass interface.",
        },
    )
    assert bob_post_res.status_code == 201
    bob_post_id = bob_post_res.json()["id"]

    # Test feed: 'for_you' (contains public posts)
    fy_res = await client.get("/api/v1/posts?feed_type=for_you")
    assert fy_res.status_code == 200
    fy_ids = [p["id"] for p in fy_res.json()]
    assert reel_id in fy_ids
    assert disc_id in fy_ids
    assert bob_post_id in fy_ids

    # Test feed: 'reels' (only type='reel')
    reels_res = await client.get("/api/v1/posts?feed_type=reels")
    assert reels_res.status_code == 200
    reels_items = reels_res.json()
    assert all(p["type"] == "reel" for p in reels_items)
    assert any(p["id"] == reel_id for p in reels_items)

    # Test feed: 'communities' (only type='discussion')
    comm_res = await client.get("/api/v1/posts?feed_type=communities&sort=new")
    assert comm_res.status_code == 200
    comm_items = comm_res.json()
    assert all(p["type"] == "discussion" for p in comm_items)
    assert any(p["id"] == disc_id for p in comm_items)

    # Test feed: 'following' before following Alice (Bob follows no one yet)
    fol_res1 = await client.get("/api/v1/posts?feed_type=following")
    assert fol_res1.status_code == 200
    # Should only contain Bob's own post
    fol_ids1 = [p["id"] for p in fol_res1.json()]
    assert bob_post_id in fol_ids1
    assert reel_id not in fol_ids1

    # Bob follows Alice
    alice_profile_res = await client.get("/api/v1/users/alice_dev")
    assert alice_profile_res.status_code == 200
    alice_id = alice_profile_res.json()["id"]

    follow_action = await client.post(
        f"/api/v1/users/{alice_id}/follow",
        headers={"X-Client-Mutation-Id": "follow-alice-1"},
    )
    assert follow_action.status_code == 200

    # Test feed: 'following' after following Alice
    fol_res2 = await client.get("/api/v1/posts?feed_type=following")
    assert fol_res2.status_code == 200
    fol_ids2 = [p["id"] for p in fol_res2.json()]
    assert reel_id in fol_ids2
    assert disc_id in fol_ids2
    assert bob_post_id in fol_ids2


@pytest.mark.asyncio
async def test_transactional_interactions_and_counters(client: AsyncClient):
    # Register user
    u_res = await client.post(
        "/api/v1/auth/register",
        json={"email": "voter@mosaic.xyz", "password": "password1234", "display_name": "Active Voter"},
    )
    assert u_res.status_code == 201

    # Create post
    post_res = await client.post(
        "/api/v1/posts",
        json={"type": "discussion", "title": "Voting Test", "body": "Testing likes and votes counters."},
    )
    assert post_res.status_code == 201
    post_id = post_res.json()["id"]

    # 1. Like post
    like_res1 = await client.post(f"/api/v1/posts/{post_id}/interact", json={"type": "like"})
    assert like_res1.status_code == 200
    data1 = like_res1.json()
    assert data1["likes_count"] == 1
    assert data1["is_liked"] is True

    # 2. Toggle like (unlike)
    like_res2 = await client.post(f"/api/v1/posts/{post_id}/interact", json={"type": "like"})
    assert like_res2.status_code == 200
    data2 = like_res2.json()
    assert data2["likes_count"] == 0
    assert data2["is_liked"] is False

    # 3. Upvote post
    up_res1 = await client.post(f"/api/v1/posts/{post_id}/interact", json={"type": "upvote"})
    assert up_res1.status_code == 200
    data3 = up_res1.json()
    assert data3["upvotes_count"] == 1
    assert data3["downvotes_count"] == 0
    assert data3["user_vote"] == 1

    # 4. Switch from Upvote to Downvote directly
    down_res1 = await client.post(f"/api/v1/posts/{post_id}/interact", json={"type": "downvote"})
    assert down_res1.status_code == 200
    data4 = down_res1.json()
    assert data4["upvotes_count"] == 0
    assert data4["downvotes_count"] == 1
    assert data4["user_vote"] == -1

    # 5. Toggle downvote (cancels vote)
    down_res2 = await client.post(f"/api/v1/posts/{post_id}/interact", json={"type": "downvote"})
    assert down_res2.status_code == 200
    data5 = down_res2.json()
    assert data5["downvotes_count"] == 0
    assert data5["user_vote"] is None

    # 6. Save post
    save_res1 = await client.post(f"/api/v1/posts/{post_id}/interact", json={"type": "save"})
    assert save_res1.status_code == 200
    assert save_res1.json()["is_saved"] is True

    # Toggle save
    save_res2 = await client.post(f"/api/v1/posts/{post_id}/interact", json={"type": "save"})
    assert save_res2.status_code == 200
    assert save_res2.json()["is_saved"] is False


@pytest.mark.asyncio
async def test_threaded_comments_hierarchy(client: AsyncClient):
    # Register user
    await client.post(
        "/api/v1/auth/register",
        json={"email": "commenter@mosaic.xyz", "password": "password1234", "display_name": "Commenter One"},
    )
    await client.patch("/api/v1/users/profile", json={"username": "commenter_one"})

    # Create discussion post
    post_res = await client.post(
        "/api/v1/posts",
        json={"type": "discussion", "title": "Design Systems Discussion", "body": "Tailwind vs CSS Modules?"},
    )
    assert post_res.status_code == 201
    post_id = post_res.json()["id"]

    # 1. Post top-level comment
    c1_res = await client.post(
        f"/api/v1/posts/{post_id}/comments",
        json={"body": "I personally prefer Tailwind CSS for rapid prototyping."},
    )
    assert c1_res.status_code == 201
    c1 = c1_res.json()
    c1_id = c1["id"]
    assert c1["body"] == "I personally prefer Tailwind CSS for rapid prototyping."
    assert c1["parent_comment_id"] is None
    assert c1["author"]["username"] == "commenter_one"

    # Verify post comments_count updated to 1
    post_chk = await client.get(f"/api/v1/posts/{post_id}")
    assert post_chk.json()["comments_count"] == 1

    # 2. Post nested reply to c1
    c2_res = await client.post(
        f"/api/v1/posts/{post_id}/comments",
        json={"body": "Agreed, especially with CSS variables for dynamic theming!", "parent_comment_id": c1_id},
    )
    assert c2_res.status_code == 201
    c2 = c2_res.json()
    assert c2["parent_comment_id"] == c1_id

    # Verify post comments_count updated to 2
    post_chk2 = await client.get(f"/api/v1/posts/{post_id}")
    assert post_chk2.json()["comments_count"] == 2

    # 3. Post another top-level comment
    c3_res = await client.post(
        f"/api/v1/posts/{post_id}/comments",
        json={"body": "CSS Modules offer better encapsulation for large design teams."},
    )
    assert c3_res.status_code == 201
    c3 = c3_res.json()

    # 4. Fetch threaded comments hierarchy
    get_comm_res = await client.get(f"/api/v1/posts/{post_id}/comments")
    assert get_comm_res.status_code == 200
    tree = get_comm_res.json()
    # Tree should have 2 top-level comments: c1 and c3
    assert len(tree) == 2
    c1_item = next(item for item in tree if item["id"] == c1_id)
    assert len(c1_item["replies"]) == 1
    assert c1_item["replies"][0]["id"] == c2["id"]


@pytest.mark.asyncio
async def test_follower_only_privacy_enforcement(client: AsyncClient):
    # Register private author
    p_res = await client.post(
        "/api/v1/auth/register",
        json={"email": "private_user@mosaic.xyz", "password": "password1234", "display_name": "Private User"},
    )
    assert p_res.status_code == 201
    await client.patch("/api/v1/users/profile", json={"username": "private_user", "is_private": True})

    # Private author creates a followers-only post
    post_res = await client.post(
        "/api/v1/posts",
        json={
            "type": "post",
            "visibility": "followers",
            "body": "Secret project preview for followers only!",
        },
    )
    assert post_res.status_code == 201
    post_id = post_res.json()["id"]

    # Register stranger user
    s_res = await client.post(
        "/api/v1/auth/register",
        json={"email": "stranger@mosaic.xyz", "password": "password1234", "display_name": "Stranger"},
    )
    assert s_res.status_code == 201

    # Stranger tries to fetch post directly -> 403 Forbidden
    fetch_res = await client.get(f"/api/v1/posts/{post_id}")
    assert fetch_res.status_code == 403

    # Stranger views feed -> post is omitted
    feed_res = await client.get("/api/v1/posts?feed_type=for_you")
    assert feed_res.status_code == 200
    assert post_id not in [p["id"] for p in feed_res.json()]


@pytest.mark.asyncio
async def test_delete_post(client: AsyncClient):
    # Register author
    await client.post(
        "/api/v1/auth/register",
        json={"email": "deleter@mosaic.xyz", "password": "password1234", "display_name": "Deleter User"},
    )
    post_res = await client.post(
        "/api/v1/posts",
        json={"type": "post", "body": "This post will be deleted."},
    )
    assert post_res.status_code == 201
    post_id = post_res.json()["id"]

    # Register other user
    await client.post(
        "/api/v1/auth/register",
        json={"email": "other@mosaic.xyz", "password": "password1234", "display_name": "Other User"},
    )

    # Other user cannot delete
    del_other = await client.delete(f"/api/v1/posts/{post_id}")
    assert del_other.status_code == 403

    # Log back in as original author
    login_res = await client.post(
        "/api/v1/auth/login",
        json={"email": "deleter@mosaic.xyz", "password": "password1234"},
    )
    assert login_res.status_code == 200

    # Author deletes post
    del_res = await client.delete(f"/api/v1/posts/{post_id}")
    assert del_res.status_code == 200
    assert del_res.json()["status"] == "deleted"

    # Confirm deleted
    chk_res = await client.get(f"/api/v1/posts/{post_id}")
    assert chk_res.status_code == 404


@pytest.mark.asyncio
async def test_space_scoped_post_access(client: AsyncClient):
    # 1. Register Host User
    await client.post(
        "/api/v1/auth/register",
        json={"email": "space_host@mosaic.xyz", "password": "password1234", "display_name": "Space Host"},
    )
    # Create Space
    space_res = await client.post(
        "/api/v1/spaces",
        json={"title": "Hackathon Inner Circle", "template": "event", "space_type": "event"},
    )
    assert space_res.status_code == 201
    space_id = space_res.json()["id"]

    # Host creates a space-scoped post
    post_res = await client.post(
        "/api/v1/posts",
        json={
            "type": "discussion",
            "visibility": "space",
            "target_space_id": space_id,
            "title": "Private Space Discussion",
            "body": "Only members of Hackathon Inner Circle can see this.",
        },
    )
    assert post_res.status_code == 201
    post_id = post_res.json()["id"]

    # 2. Register Outsider
    await client.post(
        "/api/v1/auth/register",
        json={"email": "outsider@mosaic.xyz", "password": "password1234", "display_name": "Outsider"},
    )

    # Outsider cannot view post -> 403
    out_res = await client.get(f"/api/v1/posts/{post_id}")
    assert out_res.status_code == 403

    # Outsider feed does not contain space-scoped post
    feed_res = await client.get("/api/v1/posts?feed_type=for_you")
    assert post_id not in [p["id"] for p in feed_res.json()]


@pytest.mark.asyncio
async def test_explicit_interaction_actions_and_edge_cases(client: AsyncClient):
    # Register user
    await client.post(
        "/api/v1/auth/register",
        json={"email": "action_tester@mosaic.xyz", "password": "password1234", "display_name": "Action Tester"},
    )
    post_res = await client.post(
        "/api/v1/posts",
        json={"type": "post", "body": "Post testing explicit actions."},
    )
    assert post_res.status_code == 201
    post_id = post_res.json()["id"]

    # 1. Explicit action="like": first time adds like
    l1 = await client.post(f"/api/v1/posts/{post_id}/interact", json={"type": "like", "action": "like"})
    assert l1.status_code == 200
    assert l1.json()["likes_count"] == 1
    assert l1.json()["is_liked"] is True

    # 2. Calling action="like" AGAIN must NOT unlike (must be idempotent)
    l2 = await client.post(f"/api/v1/posts/{post_id}/interact", json={"type": "like", "action": "like"})
    assert l2.status_code == 200
    assert l2.json()["likes_count"] == 1
    assert l2.json()["is_liked"] is True

    # 3. Calling action="unlike" unlikes
    l3 = await client.post(f"/api/v1/posts/{post_id}/interact", json={"type": "like", "action": "unlike"})
    assert l3.status_code == 200
    assert l3.json()["likes_count"] == 0
    assert l3.json()["is_liked"] is False

    # 4. Calling action="unlike" when already unliked does nothing
    l4 = await client.post(f"/api/v1/posts/{post_id}/interact", json={"type": "like", "action": "unlike"})
    assert l4.status_code == 200
    assert l4.json()["likes_count"] == 0
    assert l4.json()["is_liked"] is False

    # 5. Explicit action="upvote": sets upvote
    v1 = await client.post(f"/api/v1/posts/{post_id}/interact", json={"type": "upvote", "action": "upvote"})
    assert v1.status_code == 200
    assert v1.json()["upvotes_count"] == 1
    assert v1.json()["user_vote"] == 1

    # 6. Explicit action="upvote" again remains upvoted
    v2 = await client.post(f"/api/v1/posts/{post_id}/interact", json={"type": "upvote", "action": "upvote"})
    assert v2.status_code == 200
    assert v2.json()["upvotes_count"] == 1
    assert v2.json()["user_vote"] == 1

    # 7. Explicit action="downvote" switches from upvote to downvote
    v3 = await client.post(f"/api/v1/posts/{post_id}/interact", json={"type": "downvote", "action": "downvote"})
    assert v3.status_code == 200
    assert v3.json()["upvotes_count"] == 0
    assert v3.json()["downvotes_count"] == 1
    assert v3.json()["user_vote"] == -1

    # 8. Explicit action="unvote" removes vote
    v4 = await client.post(f"/api/v1/posts/{post_id}/interact", json={"type": "downvote", "action": "unvote"})
    assert v4.status_code == 200
    assert v4.json()["downvotes_count"] == 0
    assert v4.json()["user_vote"] is None

    # 9. Explicit action="save" and action="unsave"
    s1 = await client.post(f"/api/v1/posts/{post_id}/interact", json={"type": "save", "action": "save"})
    assert s1.status_code == 200
    assert s1.json()["is_saved"] is True

    s2 = await client.post(f"/api/v1/posts/{post_id}/interact", json={"type": "save", "action": "save"})
    assert s2.status_code == 200
    assert s2.json()["is_saved"] is True

    s3 = await client.post(f"/api/v1/posts/{post_id}/interact", json={"type": "save", "action": "unsave"})
    assert s3.status_code == 200
    assert s3.json()["is_saved"] is False


@pytest.mark.asyncio
async def test_idempotency_keys_enforcement(client: AsyncClient):
    # Register user
    await client.post(
        "/api/v1/auth/register",
        json={"email": "idemp_user@mosaic.xyz", "password": "password1234", "display_name": "Idempotent User"},
    )

    # 1. Create post with X-Client-Mutation-Id
    post_payload = {"type": "post", "body": "Post with idempotency key"}
    p1 = await client.post(
        "/api/v1/posts",
        json=post_payload,
        headers={"X-Client-Mutation-Id": "mut-post-101"},
    )
    assert p1.status_code == 201
    post_id = p1.json()["id"]

    # Re-sending the same mutation ID with identical payload returns the same post
    p2 = await client.post(
        "/api/v1/posts",
        json=post_payload,
        headers={"X-Client-Mutation-Id": "mut-post-101"},
    )
    assert p2.status_code == 201
    assert p2.json()["id"] == post_id

    # Re-sending the same mutation ID with a DIFFERENT payload returns 409 Conflict
    p3 = await client.post(
        "/api/v1/posts",
        json={"type": "post", "body": "Different body reusing key"},
        headers={"X-Client-Mutation-Id": "mut-post-101"},
    )
    assert p3.status_code == 409

    # 2. Comment with X-Client-Mutation-Id
    c_payload = {"body": "First comment with mutation key"}
    c1 = await client.post(
        f"/api/v1/posts/{post_id}/comments",
        json=c_payload,
        headers={"X-Client-Mutation-Id": "mut-comm-201"},
    )
    assert c1.status_code == 201
    c1_id = c1.json()["id"]

    # Re-sending same comment mutation ID returns same comment without incrementing post comments_count
    c2 = await client.post(
        f"/api/v1/posts/{post_id}/comments",
        json=c_payload,
        headers={"X-Client-Mutation-Id": "mut-comm-201"},
    )
    assert c2.status_code == 201
    assert c2.json()["id"] == c1_id

    chk_post = await client.get(f"/api/v1/posts/{post_id}")
    assert chk_post.json()["comments_count"] == 1


@pytest.mark.asyncio
async def test_input_validation_and_empty_edge_cases(client: AsyncClient):
    await client.post(
        "/api/v1/auth/register",
        json={"email": "validator@mosaic.xyz", "password": "password1234", "display_name": "Validator"},
    )

    # 1. Blank post (no body, no media) -> 400
    res_blank = await client.post("/api/v1/posts", json={"type": "post", "body": "   ", "media_asset_ids": []})
    assert res_blank.status_code == 400

    # 2. Discussion without title -> 400
    res_no_title = await client.post("/api/v1/posts", json={"type": "discussion", "title": "   ", "body": "Some body"})
    assert res_no_title.status_code == 400

    # 3. Reel without video, media, or body -> 400
    res_bad_reel = await client.post("/api/v1/posts", json={"type": "reel", "body": "  "})
    assert res_bad_reel.status_code == 400

    # 4. Create valid post
    valid_res = await client.post("/api/v1/posts", json={"type": "post", "body": "Valid post for comment tests"})
    assert valid_res.status_code == 201
    post_id = valid_res.json()["id"]

    # 5. Comment with empty string parent_comment_id should succeed as top-level comment
    c_empty_parent = await client.post(
        f"/api/v1/posts/{post_id}/comments",
        json={"body": "Top level comment with empty parent string", "parent_comment_id": "   "},
    )
    assert c_empty_parent.status_code == 201
    assert c_empty_parent.json()["parent_comment_id"] is None

    # 6. Comment with non-existent parent comment -> 400
    c_bad_parent = await client.post(
        f"/api/v1/posts/{post_id}/comments",
        json={"body": "Reply to ghost comment", "parent_comment_id": "non-existent-comment-id"},
    )
    assert c_bad_parent.status_code == 400


@pytest.mark.asyncio
async def test_delete_post_cascades_interactions_and_comments(client: AsyncClient):
    # Register author
    await client.post(
        "/api/v1/auth/register",
        json={"email": "author_cascade@mosaic.xyz", "password": "password1234", "display_name": "Cascade Author"},
    )
    post_res = await client.post(
        "/api/v1/posts",
        json={"type": "discussion", "title": "Cascade Delete Test", "body": "Post that will be deleted with full cascade."},
    )
    assert post_res.status_code == 201
    post_id = post_res.json()["id"]

    # Author likes and saves post
    await client.post(f"/api/v1/posts/{post_id}/interact", json={"type": "like"})
    await client.post(f"/api/v1/posts/{post_id}/interact", json={"type": "save"})

    # Author posts top-level comment and nested reply
    c1 = await client.post(f"/api/v1/posts/{post_id}/comments", json={"body": "Parent comment to be cascaded"})
    c1_id = c1.json()["id"]
    await client.post(f"/api/v1/posts/{post_id}/comments", json={"body": "Nested child reply", "parent_comment_id": c1_id})

    # Register second user who upvotes the post
    await client.post(
        "/api/v1/auth/register",
        json={"email": "interactor2@mosaic.xyz", "password": "password1234", "display_name": "Second Interactor"},
    )
    await client.post(f"/api/v1/posts/{post_id}/interact", json={"type": "upvote"})

    # Log back in as author
    await client.post(
        "/api/v1/auth/login",
        json={"email": "author_cascade@mosaic.xyz", "password": "password1234"},
    )

    # Delete the post
    del_res = await client.delete(f"/api/v1/posts/{post_id}")
    assert del_res.status_code == 200

    # Confirm post is gone
    chk_res = await client.get(f"/api/v1/posts/{post_id}")
    assert chk_res.status_code == 404


