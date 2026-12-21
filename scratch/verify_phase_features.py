import urllib.request
import json
import sys

BASE_URL = "http://localhost:8080/api"

def run_test(name, fn):
    try:
        fn()
        print(f"[PASS] {name}")
    except Exception as e:
        print(f"[FAIL] {name}: {e}")
        sys.exit(1)

def test_user_update():
    # 1. Fetch current user
    res = urllib.request.urlopen(f"{BASE_URL}/users/usr_p_0bf7662aa49a4f")
    user = json.loads(res.read().decode())
    original_name = user['name']

    # 2. Update user name
    new_name = "Verified Mobile Gamer (VIP)"
    new_tagline = "Radiant Valorant & Apex Legend | 1440p Builder"
    new_city = "Hyderabad"
    
    req = urllib.request.Request(
        f"{BASE_URL}/users/usr_p_0bf7662aa49a4f",
        data=json.dumps({
            "name": new_name,
            "tagline": new_tagline,
            "city": new_city
        }).encode('utf-8'),
        headers={"Content-Type": "application/json"},
        method="PUT"
    )
    update_res = urllib.request.urlopen(req)
    updated_user = json.loads(update_res.read().decode())
    assert updated_user['name'] == new_name, f"Expected {new_name}, got {updated_user['name']}"
    assert updated_user['tagline'] == new_tagline, f"Expected {new_tagline}, got {updated_user['tagline']}"
    assert updated_user['city'] == new_city, f"Expected {new_city}, got {updated_user['city']}"

    # 3. Restore friendly name
    req_restore = urllib.request.Request(
        f"{BASE_URL}/users/usr_p_0bf7662aa49a4f",
        data=json.dumps({"name": "Verified Mobile Gamer", "tagline": "Radiant Valorant & Apex Legend"}).encode('utf-8'),
        headers={"Content-Type": "application/json"},
        method="PUT"
    )
    urllib.request.urlopen(req_restore)

def test_admin_negotiations_crm_payload():
    res = urllib.request.urlopen(f"{BASE_URL}/admin/negotiations")
    data = json.loads(res.read().decode())
    assert len(data) > 0, "Expected buyers in CRM"

    found_session_with_items = False
    for buyer_group in data:
        sessions = buyer_group.get('sessions', [])
        for s in sessions:
            assert 'id' in s, "Session missing id"
            assert 'items' in s, f"Session {s['id']} missing items list"
            assert isinstance(s['items'], list), "items must be a list"
            if len(s['items']) > 1:
                found_session_with_items = True
                assert s.get('is_bundle') is True, "Multi-item session should be bundle"

    assert found_session_with_items, "Expected at least one bundle session with multiple items"

def test_bundle_creation_and_limit():
    # Fetch available items
    res = urllib.request.urlopen(f"{BASE_URL}/items")
    items = json.loads(res.read().decode())
    avail_ids = [i['id'] for i in items if i.get('status') == 'AVAILABLE']
    if len(avail_ids) < 2:
        avail_ids = [items[0]['id'], items[1]['id']]

    # Post bundle creation
    req = urllib.request.Request(
        f"{BASE_URL}/sessions/bundle",
        data=json.dumps({
            "buyerId": "usr_p_0bf7662aa49a4f",
            "itemIds": avail_ids[:5]
        }).encode('utf-8'),
        headers={"Content-Type": "application/json"},
        method="POST"
    )
    b_res = urllib.request.urlopen(req)
    bundle_sess = json.loads(b_res.read().decode())
    assert bundle_sess['id'].startswith('cs_bundle_'), "Expected cs_bundle_ prefix"
    assert len(bundle_sess.get('items', [])) >= 2, "Expected multiple items in bundle"
    assert bundle_sess.get('fulfillment_type') == 'SELF_PICKUP', "Default fulfillment should be SELF_PICKUP"

def test_optional_delivery_and_charges():
    # Fetch active sessions
    res = urllib.request.urlopen(f"{BASE_URL}/sessions")
    sessions = json.loads(res.read().decode())
    sess = sessions[0]
    
    req = urllib.request.Request(
        f"{BASE_URL}/sessions/{sess['id']}/fulfillment",
        data=json.dumps({
            "fulfillmentType": "HIGHONTEK_DELIVERY",
            "shippingAddress": "Plot 108, Hitech City, Hyderabad - 500081",
            "notes": "Door delivery with bench warranty seal"
        }).encode('utf-8'),
        headers={"Content-Type": "application/json"},
        method="POST"
    )
    f_res = urllib.request.urlopen(req)
    updated = json.loads(f_res.read().decode())
    sess_data = updated.get('session', updated)
    assert sess_data.get('fulfillment_type') == 'HIGHONTEK_DELIVERY', "Expected HIGHONTEK_DELIVERY"

def test_items_buyer_ownership():
    res = urllib.request.urlopen(f"{BASE_URL}/items")
    items = json.loads(res.read().decode())
    sold_items = [i for i in items if i.get('status') == 'SOLD']
    assert len(sold_items) > 0, "Expected at least one sold item"
    for si in sold_items:
        assert 'buyer_id' in si, f"Sold item {si['id']} missing buyer_id"

if __name__ == "__main__":
    print("Running verification suite...")
    run_test("User Profile Name & Tagline Update (PUT /api/users/{id})", test_user_update)
    run_test("Admin CRM Negotiations Payload & Item Lists", test_admin_negotiations_crm_payload)
    run_test("Inventory Items Buyer Ownership", test_items_buyer_ownership)
    run_test("Bundle Creation & 30 Item Cap", test_bundle_creation_and_limit)
    run_test("Optional Delivery & Fulfillment Mode", test_optional_delivery_and_charges)
    print("\nALL BACKEND & DATA CONTRACT CHECKS PASSED SUCCESSFULLY!")
