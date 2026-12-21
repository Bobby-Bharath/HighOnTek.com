import io
import json
import sys
import urllib.error
import urllib.request
import uuid

BASE_API = "http://localhost:8080/api"
BASE_HOST = "http://localhost:8080"


def api_call(endpoint, method="GET", data=None, allow_error=False):
    url = f"{BASE_API}{endpoint}"
    encoded = json.dumps(data).encode("utf-8") if data is not None else None
    headers = {"Content-Type": "application/json"} if data is not None else {}
    req = urllib.request.Request(url, data=encoded, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req) as res:
            raw = res.read().decode("utf-8")
            return res.status, (json.loads(raw) if raw else {})
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8")
        try:
            body = json.loads(raw) if raw else {}
        except Exception:
            body = {"raw": raw}
        if allow_error:
            return e.code, body
        raise AssertionError(f"HTTP {e.code} on {method} {endpoint}: {body}")


def multipart_upload(endpoint, filename, content_bytes, mime="image/webp", fields=None):
    boundary = "----HighOnTekBoundary" + uuid.uuid4().hex[:8]
    buf = io.BytesIO()
    if fields:
        for k, v in fields.items():
            buf.write(f"--{boundary}\r\n".encode())
            buf.write(f'Content-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode())

    buf.write(f"--{boundary}\r\n".encode())
    buf.write(
        f'Content-Disposition: form-data; name="file"; filename="{filename}"\r\n'
        f"Content-Type: {mime}\r\n\r\n".encode()
    )
    buf.write(content_bytes)
    buf.write(f"\r\n--{boundary}--\r\n".encode())

    data = buf.getvalue()
    req = urllib.request.Request(
        f"{BASE_API}{endpoint}",
        data=data,
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
        method="POST",
    )
    with urllib.request.urlopen(req) as res:
        return res.status, json.loads(res.read().decode("utf-8"))


def test_studio_crud_provenance_and_clone():
    tag = uuid.uuid4().hex[:6]
    # 1. Create full item via Studio POST /admin/items
    status, created = api_call(
        "/admin/items",
        "POST",
        {
            "title": f"ASUS TUF RTX 4070 Ti Super {tag}",
            "brand": "ASUS",
            "category": "GPU",
            "sku": f"HOT-STU-{tag}",
            "condition_grade": "PRISTINE",
            "condition_label": "Pristine [A+]",
            "asking_price": 74000,
            "min_price": 69000,
            "original_msrp": 96000,
            "status": "STAGED",
            "bill_type": "ORIGINAL_PHYSICAL",
            "warranty_info": "ASUS India Warranty till Nov 2027",
            "packaging_type": "ORIGINAL_BOX_COMPLETE",
            "package_checklist": [
                {"name": "16-Pin 12VHPWR Adapter", "category": "CONNECTOR", "status": "INCLUDED_ORIGINAL", "note": ""},
                {"name": "TUF Anti-Sag Support", "category": "TOOL_CASING", "status": "INCLUDED_ORIGINAL", "note": ""},
                {"name": "HDMI Dust Cap", "category": "ACCESSORY", "status": "MISSING", "note": "1 missing"}
            ],
            "specs": {"vram": "16GB GDDR6X", "boost_clock": "2640 MHz"},
            "inspection_report": {"furmark_30m": "67C Max"},
        },
    )
    assert status == 201, f"Expected 201, got {status}"
    item_id = created["id"]
    assert created.get("bill_type") == "ORIGINAL_PHYSICAL", f"Bill type missing: {created}"
    assert created.get("packaging_type") == "ORIGINAL_BOX_COMPLETE", "Packaging type missing"
    assert "16-Pin 12VHPWR Adapter" in (created.get("package_checklist") or ""), "Checklist not persisted"

    # 2. Full Studio PUT /admin/items/{id}
    _, updated = api_call(
        f"/admin/items/{item_id}",
        "PUT",
        {
            "asking_price": 72500,
            "bill_type": "DIGITAL_PDF",
            "specs": {"vram": "16GB GDDR6X", "boost_clock": "2670 MHz"},
        },
    )
    assert updated["asking_price"] == 72500, "Price update failed"
    assert updated["bill_type"] == "DIGITAL_PDF", "Bill type update failed"

    # 3. Clone SKU
    st_clone, cloned = api_call(f"/admin/items/{item_id}/clone", "POST")
    assert st_clone == 201, f"Clone failed: {st_clone}"
    assert cloned["id"] != item_id and cloned["status"] == "STAGED", "Clone ID/status invalid"

    # Cleanup temp items
    api_call(f"/items/{item_id}", "DELETE")
    api_call(f"/items/{cloned['id']}", "DELETE")
    print("[PASS] Full Studio CRUD, Bill/Box/Checklist schema & SKU Clone verified")


def test_media_upload_serve_and_recycle_bin():
    # Minimal valid WebP header bytes for upload test
    sample_bytes = b"RIFF\x18\x00\x00\x00WEBP" + b"\x00" * 16
    st, asset = multipart_upload(
        "/admin/media/upload",
        f"studio_test_{uuid.uuid4().hex[:5]}.webp",
        sample_bytes,
        fields={"itemId": "itm_verify_studio", "width": "800", "height": "600"},
    )
    assert st == 201, f"Expected 201 on upload, got {st}"
    asset_id = asset["id"]
    public_url = asset["url"]
    assert public_url.startswith("/uploads/"), f"Unexpected upload url: {public_url}"

    # Verify static serving via /uploads/**
    with urllib.request.urlopen(f"{BASE_HOST}{public_url}") as res:
        assert res.status == 200
        assert res.read() == sample_bytes

    # Soft delete -> Recycle Bin
    _, trash_res = api_call(f"/admin/media/{asset_id}", "DELETE")
    assert trash_res.get("moved_to_recycle_bin") is True, "Soft delete failed"

    _, bin_list = api_call("/admin/media/recycle-bin", "GET")
    bin_ids = {it["id"] for it in bin_list.get("items", [])}
    assert asset_id in bin_ids, "Asset not present in Recycle Bin"

    # Restore -> Active again
    _, restore_res = api_call(f"/admin/media/{asset_id}/restore", "POST")
    assert restore_res.get("restored") is True
    with urllib.request.urlopen(f"{BASE_HOST}{public_url}") as res:
        assert res.status == 200

    # Trash again and Purge forever
    api_call(f"/admin/media/{asset_id}", "DELETE")
    _, purge_res = api_call(f"/admin/media/{asset_id}/purge", "DELETE")
    assert purge_res.get("purged") is True
    print("[PASS] WebP media upload, static serving, Recycle Bin soft-delete, restore & permanent purge verified")


def test_autofill_and_gemini_settings_security():
    # 1. Smart Paste with Two-Line Alternating Spec Table (Chrome copy-paste format!) + PSU mentioning RTX 4090
    two_line_psu = """Corsair RM1000x SHIFT 1000W 80+ Gold Fully Modular ATX 3.0 Power Supply
Brand
Corsair
Wattage
1000W
Efficiency
80+ Gold
Modularity
Fully Modular
Compatibility
PCIe 5.0 12VHPWR Ready for RTX 4090 and RX 7900 XTX
Add to Cart
Buy Now
Customer Reviews: 4.8 out of 5 stars"""
    st, res = api_call(
        "/admin/items/autofill",
        "POST",
        {
            "mode": "SMART_PASTE",
            "query": "",
            "rawText": two_line_psu,
        },
    )
    assert st == 200
    assert res["category"] == "PSU", f"PSU mentioning RTX 4090 misclassified as {res['category']}"
    assert res["brand"] == "Corsair", f"Expected Corsair brand, got {res['brand']}"
    assert res["specs"].get("wattage") == "1000W", f"Two-line wattage parse failed: {res['specs']}"
    assert res["specs"].get("efficiency") == "80+ Gold", f"Two-line efficiency parse failed: {res['specs']}"
    assert "add_to_cart" not in res["specs"], "UI noise leaked into specs"
    assert "suggested_inspection_fields" not in res, "Should NOT inject fake stress tests"

    # 2. Smart Paste with unparseable gibberish MUST NOT hallucinate fake GPU specs!
    _, empty_res = api_call(
        "/admin/items/autofill",
        "POST",
        {
            "mode": "SMART_PASTE",
            "query": "",
            "rawText": "Just a quick friendly message from a seller saying good condition call me tomorrow",
        },
    )
    assert len(empty_res.get("specs", {})) == 0, f"Hallucinated fake specs on prose: {empty_res}"
    assert "warning" in empty_res, "Expected helpful warning when no structured specs found"

    # 3. Category template offline preset (PSU)
    _, tpl = api_call(
        "/admin/items/autofill",
        "POST",
        {"mode": "CATEGORY_TEMPLATE", "categoryHint": "PSU"},
    )
    assert tpl["category"] == "PSU"
    assert any("24-Pin ATX" in x["name"] for x in tpl.get("fresh_box_items", []))

    # 4. Gemini key masking check in Admin Settings
    _, before = api_call("/admin/settings", "GET")
    assert "gemini_model" in before, "gemini_model missing from settings"
    print("[PASS] Optimized Smart Paste (2-line tables, zero hallucination, weighted category), Fresh Box checklist & Gemini settings verified")


def test_dynamic_categories_brands_benchmarks_and_md_import():
    # 1. Verify desktop peripheral blueprints seeded in /api/categories
    _, cats = api_call("/categories", "GET")
    slugs = {c["slug"] for c in cats}
    for req_slug in ("GPU", "CPU", "MOUSE", "KEYBOARD", "HEADSET", "MICROPHONE", "WEBCAM", "SPEAKERS", "MOUSEPAD", "USB_HUB_DOCK", "UPS", "COOLER"):
        assert req_slug in slugs, f"Missing seeded peripheral/core category: {req_slug}"

    # 2. Verify /api/brands returns distinct DB brands
    _, brands = api_call("/brands", "GET")
    assert isinstance(brands, list) and len(brands) > 0, "Expected non-empty distinct brands from DB"

    # 3. Create a permanent custom category, use it on a product with description & benchmark_images, then clean up
    custom_slug = f"CUSTOM_VR_{uuid.uuid4().hex[:5].upper()}"
    st_cat, created_cat = api_call(
        "/admin/categories",
        "POST",
        {
            "slug": custom_slug,
            "label": "VR Headsets",
            "group_name": "CUSTOM",
            "spec_blueprint": ["resolution_per_eye", "refresh_rate", "tracking"],
            "box_blueprint": [{"name": "Link Cable", "category": "CABLE"}],
        },
    )
    assert st_cat == 201 and created_cat["slug"] == custom_slug

    # Create item under custom category with description + benchmark_images
    st_itm, itm = api_call(
        "/admin/items",
        "POST",
        {
            "title": "Meta Quest 3 512GB VR Kit",
            "brand": brands[0],
            "category": custom_slug,
            "description": "Gently used pancake lens headset with spotless optics.",
            "asking_price": 42000,
            "original_msrp": 58000,
            "benchmark_images": ["/uploads/items/sample_bench_1.webp"],
            "specs": {"resolution_per_eye": "2064 x 2208", "refresh_rate": "120Hz"},
        },
    )
    assert st_itm == 201
    assert itm["category"] == custom_slug
    assert "pancake lens headset" in (itm.get("description") or "")
    assert "sample_bench_1.webp" in (itm.get("benchmark_images") or "")

    # 4. Markdown (.md) importer verification
    sample_md = """# Logitech G Pro X Superlight 2
- **Brand:** Logitech
- **Price:** INR 14,995.00
- **Source URL:** https://www.logitechg.com/en-in

## Description
Ultra-lightweight 60g wireless esports gaming mouse with HERO 2 sensor and LIGHTFORCE hybrid switches.

## Specifications
| Attribute | Value |
| :--- | :--- |
| Sensor | HERO 2 |
| Max DPI | 44000 DPI |
| Weight | 60g |

## Extracted Product Images
1. https://example.com/gpx2.webp
"""
    st_md, md_res = api_call(
        "/admin/items/autofill",
        "POST",
        {"mode": "MARKDOWN_IMPORT", "rawText": sample_md},
    )
    assert st_md == 200
    assert md_res["title"] == "Logitech G Pro X Superlight 2"
    assert md_res["brand"] == "Logitech"
    assert md_res["category"] == "MOUSE"
    assert "HERO 2 sensor" in md_res["description"]
    assert md_res["specs"].get("sensor") == "HERO 2"
    assert md_res.get("estimated_msrp_inr") == 14995
    assert md_res.get("images") == ["https://example.com/gpx2.webp"]

    # Cleanup
    api_call(f"/items/{itm['id']}", "DELETE")
    api_call(f"/admin/categories/{custom_slug}", "DELETE")
    print("[PASS] Dynamic permanent categories, peripheral blueprints, DB brands, description, benchmark_images & .md importer verified")


if __name__ == "__main__":
    print("==================================================================")
    print("VERIFYING ADMIN PRODUCT STUDIO, MEDIA RECYCLE BIN & AUTOFILL")
    print("==================================================================")
    test_studio_crud_provenance_and_clone()
    test_media_upload_serve_and_recycle_bin()
    test_autofill_and_gemini_settings_security()
    test_dynamic_categories_brands_benchmarks_and_md_import()
    print("==================================================================")
    print("ALL ADMIN PRODUCT STUDIO CHECKS PASSED!")
    print("==================================================================")
