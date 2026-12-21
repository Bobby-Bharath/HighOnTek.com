import json
import sys
import urllib.error
import urllib.request
import uuid

BASE_URL = "http://localhost:8080/api"
BUYER_ID = "usr_p_0bf7662aa49a4f"


def api_call(endpoint, method="GET", data=None, allow_error=False):
    url = f"{BASE_URL}{endpoint}"
    encoded_data = json.dumps(data).encode("utf-8") if data is not None else None
    headers = {"Content-Type": "application/json"} if data is not None else {}
    req = urllib.request.Request(url, data=encoded_data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req) as res:
            content = res.read().decode("utf-8")
            return res.status, (json.loads(content) if content else {})
    except urllib.error.HTTPError as e:
        content = e.read().decode("utf-8")
        try:
            body = json.loads(content) if content else {}
        except Exception:
            body = {"raw": content}
        if allow_error:
            return e.code, body
        raise AssertionError(f"HTTP {e.code} on {method} {endpoint}: {body}")


def get_price(item):
    return item.get("asking_price", item.get("askingPrice"))


def run_verification():
    tag = uuid.uuid4().hex[:6]
    batch_name = f"WISHLIST_VERIFY_{tag}"

    # 1. Create 3 temporary test items via bulk-intake and publish them to AVAILABLE
    status, bulk_res = api_call(
        "/admin/items/bulk-intake",
        "POST",
        {
            "batchGroup": batch_name,
            "items": [
                {
                    "title": f"Verify GPU RTX 4080 {tag}",
                    "brand": "NVIDIA",
                    "category": "GPU",
                    "askingPrice": 90000,
                    "minPrice": 82000,
                },
                {
                    "title": f"Verify CPU Ryzen 7800X3D {tag}",
                    "brand": "AMD",
                    "category": "CPU",
                    "askingPrice": 35000,
                    "minPrice": 31000,
                },
                {
                    "title": f"Verify SSD 2TB NVMe {tag}",
                    "brand": "Samsung",
                    "category": "Storage",
                    "askingPrice": 15000,
                    "minPrice": 12000,
                },
            ],
        },
    )
    assert status in (200, 201), f"Unexpected bulk-intake status {status}"
    item_ids = [it["id"] for it in bulk_res["items"]]
    gpu_id, cpu_id, ssd_id = item_ids

    api_call(
        "/admin/items/bulk-status",
        "POST",
        {"itemIds": item_ids, "status": "AVAILABLE"},
    )
    print(f"[PASS] Created and published 3 verification items: {item_ids}")

    created_bundle_ids = []
    try:
        # 2. Bundle Folders CRUD: Create multiple folders, rename/update, list
        st1, b1 = api_call(
            "/wishlist/bundles",
            "POST",
            {
                "userId": BUYER_ID,
                "name": f"Gaming Rig {tag}",
                "itemIds": [gpu_id, cpu_id],
                "customOffer": 120000,
            },
        )
        assert st1 == 201, f"Expected 201 creating bundle 1, got {st1}"
        b1_id = b1["id"]
        created_bundle_ids.append(b1_id)

        st2, b2 = api_call(
            "/wishlist/bundles",
            "POST",
            {
                "userId": BUYER_ID,
                "name": f"Storage Upgrade {tag}",
                "itemIds": [ssd_id],
                "customOffer": 14000,
            },
        )
        assert st2 == 201, f"Expected 201 creating bundle 2, got {st2}"
        b2_id = b2["id"]
        created_bundle_ids.append(b2_id)

        _, b1_updated = api_call(
            f"/wishlist/bundles/{b1_id}",
            "PUT",
            {
                "name": f"Gaming Rig Pro {tag}",
                "itemIds": [gpu_id, cpu_id],
                "customOffer": 118000,
            },
        )
        assert b1_updated["name"] == f"Gaming Rig Pro {tag}", "Bundle rename failed"

        _, listed = api_call(f"/wishlist/bundles?userId={BUYER_ID}", "GET")
        listed_ids = {b["id"] for b in listed}
        assert b1_id in listed_ids and b2_id in listed_ids, "Created bundles missing from GET list"
        print("[PASS] Bundle folder CRUD (create multiple, rename/update, list)")

        # 3. Lock GPU -> verify /wishlist/items/lookup retains metadata with LOCKED status
        _, lock_res = api_call(f"/admin/items/{gpu_id}/lock", "POST")
        assert lock_res["status"] == "LOCKED", f"Expected LOCKED, got {lock_res}"

        _, lookup_res = api_call("/wishlist/items/lookup", "POST", {"itemIds": item_ids})
        lookup_map = {it["id"]: it for it in lookup_res}
        assert lookup_map[gpu_id]["status"] == "LOCKED", "Lookup did not report GPU as LOCKED"
        assert lookup_map[cpu_id]["status"] == "AVAILABLE", "Lookup did not report CPU as AVAILABLE"
        print("[PASS] Wishlist items lookup exposes LOCKED metadata cleanly")

        # 4. Change CPU price -> verify lookup + /sessions/bundle reflect updated price & exclude LOCKED GPU
        _, price_res = api_call(f"/admin/items/{cpu_id}/price", "PATCH", {"askingPrice": 32500})
        assert float(get_price(price_res)) == 32500, f"Price update failed: {price_res}"

        _, lookup_after_price = api_call("/wishlist/items/lookup", "POST", {"itemIds": [cpu_id]})
        assert float(get_price(lookup_after_price[0])) == 32500, "Lookup did not reflect updated CPU price"

        st_sess, sess1 = api_call(
            "/sessions/bundle",
            "POST",
            {
                "buyerId": BUYER_ID,
                "itemIds": [gpu_id, cpu_id],
                "bundleName": f"Gaming Rig Pro {tag}",
            },
        )
        assert st_sess in (200, 201), f"Bundle session creation failed with status {st_sess}"
        sess_items = sess1.get("items") or []
        sess_item_ids = [it["id"] for it in sess_items]
        assert gpu_id not in sess_item_ids, "LOCKED GPU must be excluded from bundle session!"
        assert cpu_id in sess_item_ids, "AVAILABLE CPU must remain in bundle session!"
        sess_asking = float(get_price(sess1))
        assert sess_asking == 32500, f"Expected bundle session asking price 32500 (updated CPU only), got {sess_asking}"
        print("[PASS] Bundle session excludes LOCKED item and reflects updated live asking price (32500)")

        # 5. If ALL items in bundle are LOCKED, POST /sessions/bundle MUST return 409 Conflict
        st_conflict, conflict_body = api_call(
            "/sessions/bundle",
            "POST",
            {
                "buyerId": BUYER_ID,
                "itemIds": [gpu_id],
                "bundleName": "Locked Only Bundle",
            },
            allow_error=True,
        )
        assert st_conflict == 409, f"Expected 409 Conflict when all items locked, got {st_conflict}: {conflict_body}"
        print("[PASS] All-locked bundle request properly rejected with 409 Conflict")

        # 6. Unlock GPU & restore CPU price, then submit multiple bundles together
        _, unlock_res = api_call(f"/admin/items/{gpu_id}/unlock", "POST")
        assert unlock_res["status"] == "AVAILABLE", "GPU unlock failed"
        api_call(f"/admin/items/{cpu_id}/price", "PATCH", {"askingPrice": 35000})

        _, sess_b1 = api_call(
            "/sessions/bundle",
            "POST",
            {
                "buyerId": BUYER_ID,
                "itemIds": [gpu_id, cpu_id],
                "bundleName": f"Gaming Rig Pro {tag}",
            },
        )
        _, sess_b2 = api_call(
            "/sessions/bundle",
            "POST",
            {
                "buyerId": BUYER_ID,
                "itemIds": [ssd_id],
                "bundleName": f"Storage Upgrade {tag}",
            },
        )
        assert len(sess_b1.get("items", [])) == 2, "First multi-bundle session item count mismatch"
        assert float(get_price(sess_b1)) == 125000, f"Expected 125000, got {get_price(sess_b1)}"
        assert len(sess_b2.get("items", [])) == 1, "Second multi-bundle session item count mismatch"
        assert float(get_price(sess_b2)) == 15000, f"Expected 15000, got {get_price(sess_b2)}"
        print("[PASS] Multi-bundle request creates distinct sessions with accurate totals (125000 + 15000)")

    finally:
        # Cleanup: delete created bundle folders and restore temp items to STAGED so seed catalog stays clean
        for b_id in created_bundle_ids:
            try:
                api_call(f"/wishlist/bundles/{b_id}", "DELETE")
            except Exception as e:
                print(f"[WARN] Failed to delete bundle {b_id}: {e}")
        try:
            api_call(
                "/admin/items/bulk-status",
                "POST",
                {"itemIds": item_ids, "status": "STAGED"},
            )
        except Exception as e:
            print(f"[WARN] Failed to revert verification items to STAGED: {e}")

    # Verify deletion
    _, after_del = api_call(f"/wishlist/bundles?userId={BUYER_ID}", "GET")
    after_ids = {b["id"] for b in after_del}
    for b_id in created_bundle_ids:
        assert b_id not in after_ids, f"Deleted bundle {b_id} still listed"
    print("[PASS] Bundle folder DELETE verified and verification items restored to STAGED")


if __name__ == "__main__":
    print("==================================================================")
    print("VERIFYING WISHLIST BUNDLE FOLDERS, LOCK EXCLUSION & LIVE PRICING")
    print("==================================================================")
    run_verification()
    print("==================================================================")
    print("ALL WISHLIST & BUNDLE VERIFICATION CHECKS PASSED!")
    print("==================================================================")
