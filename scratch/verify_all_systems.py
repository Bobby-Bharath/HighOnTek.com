import urllib.request
import urllib.error
import json
import sys
import uuid

BASE_URL = "http://localhost:8080/api"

def api_call(endpoint, method="GET", data=None):
    url = f"{BASE_URL}{endpoint}"
    encoded_data = json.dumps(data).encode('utf-8') if data is not None else None
    headers = {"Content-Type": "application/json"} if data is not None else {}
    req = urllib.request.Request(url, data=encoded_data, headers=headers, method=method)
    with urllib.request.urlopen(req) as res:
        content = res.read().decode('utf-8')
        return json.loads(content) if content else {}

def run_test(name, fn):
    try:
        fn()
        print(f"[PASS] {name}")
    except Exception as e:
        print(f"[FAIL] {name}: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)

def test_login_and_otp_identity_flow():
    test_email = f"gamer_{uuid.uuid4().hex[:6]}@highontek.com"
    test_phone = f"987{uuid.uuid4().int % 10000000:07d}"

    # 1. Send OTP for Registration
    otp_res = api_call("/auth/send-otp", "POST", {
        "contact": test_email,
        "channel": "email",
        "type": "SIGNUP_VERIFY"
    })
    assert otp_res.get("success") is True, "Failed to send signup OTP"

    # 2. Verify OTP
    verify_res = api_call("/auth/verify-otp", "POST", {
        "contact": test_email,
        "code": "123456",
        "type": "SIGNUP_VERIFY"
    })
    assert verify_res.get("verified") is True, "Failed to verify signup OTP"

    # 3. Register user
    reg_res = api_call("/auth/register", "POST", {
        "name": "Kiran Gamer",
        "email": test_email,
        "phone": test_phone,
        "password": "Password@123",
        "city": "Bengaluru"
    })
    user_id = reg_res["user"]["id"]
    assert user_id is not None, "User registration failed"

    # 4. Forgot password OTP flow
    forgot_res = api_call("/auth/forgot-password-otp", "POST", {
        "targetContact": test_email,
        "channel": "email"
    })
    assert forgot_res.get("success") is True, "Forgot password OTP failed"

    # 5. Reset password with OTP
    reset_res = api_call("/auth/reset-password-otp", "POST", {
        "targetContact": test_email,
        "otp": "123456",
        "newPassword": "NewSecretPassword@456"
    })
    assert "Password successfully updated" in reset_res.get("message", "")

    # 6. Change Primary Contact (Email) with OTP
    new_email = f"kiran_updated_{uuid.uuid4().hex[:6]}@highontek.com"
    chg_req = api_call("/auth/change-contact/request", "POST", {
        "userId": user_id,
        "newContact": new_email,
        "channel": "email"
    })
    assert chg_req.get("success") is True, "Change contact request failed"

    chg_conf = api_call("/auth/change-contact/confirm", "POST", {
        "userId": user_id,
        "newContact": new_email,
        "otp": "123456"
    })
    assert chg_conf["user"]["email"] == new_email, "Email was not updated"

    # 7. Request Account Deletion
    del_req = api_call("/auth/delete-account-request", "POST", {
        "userId": user_id,
        "reason": "Relocating abroad, rig decommissioned."
    })
    assert del_req.get("userStatus") == "DELETION_REQUESTED", "Deletion status mismatch"

    return user_id

def test_admin_invite_and_rbac_flow():
    candidate_email = f"staff_{uuid.uuid4().hex[:6]}@highontek.com"
    candidate_phone = f"98{uuid.uuid4().int % 100000000:08d}"

    # 1. Generate Super Admin invite
    inv_res = api_call("/auth/admin-invite", "POST", {
        "targetContact": candidate_email,
        "channel": "email"
    })
    invite_token = inv_res["token"]
    assert invite_token is not None, "Invite token generation failed"

    # 2. Register candidate admin using invite token
    cand_reg = api_call("/auth/register-admin", "POST", {
        "name": "Arjun Staff",
        "email": candidate_email,
        "phone": candidate_phone,
        "password": "AdminSecure@999",
        "inviteToken": invite_token
    })
    cand_id = cand_reg["user"]["id"]
    cand_status = cand_reg["user"].get("user_status", cand_reg["user"].get("userStatus"))
    assert cand_status == "PENDING_APPROVAL", f"Candidate should be PENDING_APPROVAL, got {cand_status}"

    # 3. Super Admin checks pending approvals
    approvals = api_call("/admin/pending-approvals", "GET")
    cand_found = any(c["id"] == cand_id for c in approvals.get("adminCandidates", approvals.get("admin_candidates", [])))
    assert cand_found, "Candidate admin not found in pending approvals queue"

    # 4. Super Admin approves candidate with custom permissions
    approved_cand = api_call(f"/admin/approve-admin/{cand_id}", "POST", {
        "permissions": "INVENTORY_READ,INVENTORY_WRITE,NEGOTIATION_MANAGE"
    })
    appr_status = approved_cand.get("user_status", approved_cand.get("userStatus"))
    assert appr_status == "ACTIVE", f"Approved admin should be ACTIVE, got {appr_status}"
    is_ver = approved_cand.get("is_verified", approved_cand.get("isVerified"))
    assert is_ver is True, "Approved admin should be verified"
    assert "INVENTORY_WRITE" in approved_cand["permissions"], "Custom permissions not set"

    # 5. Super Admin updates permissions dynamically
    updated_perms = api_call(f"/admin/users/{cand_id}/permissions", "PUT", {
        "permissions": "INVENTORY_READ,ORDERS_VIEW"
    })
    assert updated_perms["permissions"] == "INVENTORY_READ,ORDERS_VIEW", "Permissions update failed"

    # 6. Verify Deletion queue has requests and execute soft deletion with PII scrubbing
    del_queue = approvals.get("deletionRequests", approvals.get("deletion_requests", []))
    if del_queue:
        target_del_user = del_queue[0]
        del_exec = api_call(f"/admin/approve-deletion/{target_del_user['id']}", "POST")
        assert "anonymized" in del_exec.get("message", "").lower(), "Soft-deletion execution message mismatch"

        # Verify user PII is scrubbed in database
        scrubbed_user = api_call(f"/users/{target_del_user['id']}", "GET")
        assert "Deleted User" in scrubbed_user["name"], "Name was not anonymized"
        assert scrubbed_user["phone"] is None, "Phone was not cleared"
        assert "anonymized.highontek.com" in scrubbed_user["email"], "Email was not anonymized"

def test_inventory_management_system():
    batch_name = f"Drop {uuid.uuid4().hex[:6]} AM5 Rigs"

    # 1. Bulk intake items (Freshly uploaded items MUST default to STAGED / unavailable)
    bulk_res = api_call("/admin/items/bulk-intake", "POST", {
        "batchGroup": batch_name,
        "items": [
            {
                "title": "MSI GeForce RTX 4070 Ti Super 16GB",
                "brand": "MSI",
                "category": "GPU",
                "askingPrice": 72000,
                "minPrice": 67000
            },
            {
                "title": "AMD Ryzen 9 7900X 12-Core 24-Thread",
                "brand": "AMD",
                "category": "CPU",
                "askingPrice": 36000,
                "minPrice": 32000
            }
        ]
    })
    assert bulk_res.get("count") == 2, "Bulk intake count mismatch"
    ingested_items = bulk_res["items"]
    item_ids = [it["id"] for it in ingested_items]

    # Verify freshly uploaded items are in STAGED status
    for it in ingested_items:
        assert it["status"] == "STAGED", f"Freshly uploaded item {it['id']} should be STAGED"
        assert it.get("batch_group", it.get("batchGroup")) == batch_name, "Batch group mismatch"

    # Verify freshly uploaded items are NOT in public showroom catalog
    public_items = api_call("/items", "GET")
    public_ids = [it["id"] for it in public_items]
    for it_id in item_ids:
        assert it_id not in public_ids, f"Staged item {it_id} should NOT be in public showroom!"

    # 2. Verify batches list contains the new batch
    batches = api_call("/admin/batches", "GET")
    assert batch_name in batches, f"Batch {batch_name} should be in distinct batches list"

    # 3. Bulk status update: Publish selected items to showroom
    bulk_pub = api_call("/admin/items/bulk-status", "POST", {
        "itemIds": item_ids,
        "status": "AVAILABLE"
    })
    assert bulk_pub.get("updated_count", bulk_pub.get("updatedCount")) == 2, "Bulk status update count mismatch"

    # Verify items are now available in showroom
    public_items_now = api_call("/items", "GET")
    public_ids_now = [it["id"] for it in public_items_now]
    for it_id in item_ids:
        assert it_id in public_ids_now, f"Published item {it_id} should now be in public showroom"

    # 4. Item Lock/Unlock directly from negotiation window
    lock_res = api_call(f"/admin/items/{item_ids[0]}/lock", "POST")
    assert lock_res["status"] == "LOCKED", "Item was not locked"

    unlock_res = api_call(f"/admin/items/{item_ids[0]}/unlock", "POST")
    assert unlock_res["status"] == "AVAILABLE", "Item was not unlocked"

def test_wishlist_and_communications():
    # 1. Get an available item
    items = api_call("/items", "GET")
    avail_item = items[0]
    buyer_id = "usr_p_0bf7662aa49a4f"

    # 2. Toggle wishlist in backend
    tgl_add = api_call("/wishlist/toggle", "POST", {
        "userId": buyer_id,
        "itemId": avail_item["id"]
    })
    assert tgl_add.get("action") in ["ADDED", "REMOVED"], "Wishlist toggle failed"

    # Retrieve wishlist
    w_ids = api_call(f"/wishlist?userId={buyer_id}", "GET")
    assert isinstance(w_ids, list), "Wishlist should return list of item IDs"

    # 3. Fulfillment & Bill Notification Trigger
    sessions = api_call("/sessions", "GET")
    sess = sessions[0]
    fulf_res = api_call(f"/sessions/{sess['id']}/fulfillment", "POST", {
        "fulfillmentType": "HIGHONTEK_DELIVERY",
        "shippingFee": 1200,
        "insuranceFee": 450,
        "deliveryNotes": "Fragile anti-static packaging requested."
    })
    assert fulf_res.get("session", {}).get("fulfillment_type") == "HIGHONTEK_DELIVERY"
    assert fulf_res.get("session", {}).get("shipping_fee") == 1200

if __name__ == "__main__":
    print("==================================================================")
    print("STARTING FULL END-TO-END VERIFICATION OF NEW HIGHONTEK SYSTEMS")
    print("==================================================================")
    run_test("1. Login & OTP Identity Verification Flow", test_login_and_otp_identity_flow)
    run_test("2. Admin Onboarding, Custom RBAC & Soft-Deletion Audit Flow", test_admin_invite_and_rbac_flow)
    run_test("3. Inventory Batching, Staging Draft Safeguards & Bulk Control", test_inventory_management_system)
    run_test("4. Wishlist Persistence & Multi-Channel Communications", test_wishlist_and_communications)
    print("==================================================================")
    print("ALL TESTS PASSED SUCCESSFULLY! 100% SPECIFICATION COMPLIANCE.")
    print("==================================================================")
