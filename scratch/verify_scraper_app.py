import sys
from pathlib import Path

APP_BACKEND = Path(__file__).resolve().parent.parent / "product-scraper-app" / "backend"
sys.path.insert(0, str(APP_BACKEND))

from fastapi.testclient import TestClient

from main import app
from scraper import extract_product_from_html


def run():
    # 0. Ensure zero google-genai references remain in backend/*.py
    for py_file in APP_BACKEND.glob("*.py"):
        txt = py_file.read_text(encoding="utf-8")
        assert "google.genai" not in txt and "google-genai" not in txt, f"AI dependency found in {py_file.name}"

    # 1. Test JSON-LD ProductGroup extraction
    jsonld_html = """
    <html><head>
    <script type="application/ld+json">
    {
      "@context": "https://schema.org",
      "@type": "ProductGroup",
      "name": "ASUS ROG Strix RTX 4080 OC",
      "brand": {"@type": "Brand", "name": "ASUS"},
      "description": "Triple-fan flagship RTX 4080 graphics card.",
      "image": ["https://example.com/4080.webp"],
      "additionalProperty": [
        {"@type": "PropertyValue", "name": "VRAM", "value": "16GB GDDR6X"},
        {"@type": "PropertyValue", "name": "Boost Clock", "value": "2655 MHz"}
      ],
      "hasVariant": [
        {
          "@type": "Product",
          "sku": "STRIX-4080-BLK",
          "color": "Black",
          "size": "16GB",
          "image": "https://example.com/4080-black.webp",
          "offers": {"price": "118000", "priceCurrency": "INR", "availability": "https://schema.org/InStock"}
        },
        {
          "@type": "Product",
          "sku": "STRIX-4080-WHT",
          "color": "White",
          "size": "16GB",
          "image": "https://example.com/4080-white.webp",
          "offers": {"price": "124000", "priceCurrency": "INR", "availability": "https://schema.org/OutOfStock"}
        }
      ]
    }
    </script>
    </head><body></body></html>
    """
    p_jsonld = extract_product_from_html(jsonld_html, "https://example.com/p/4080")
    assert p_jsonld and p_jsonld.extraction_method == "json_ld"
    assert p_jsonld.brand == "ASUS"
    assert p_jsonld.specifications["VRAM"] == "16GB GDDR6X"
    assert len(p_jsonld.variants) == 2
    assert p_jsonld.variants[0].in_stock is True and p_jsonld.variants[1].in_stock is False

    # 2. Test Next.js __NEXT_DATA__ extraction
    next_html = """
    <html><head>
    <script id="__NEXT_DATA__" type="application/json">
    {
      "props": {
        "pageProps": {
          "product": {
            "name": "AMD Ryzen 7 7800X3D",
            "brand": {"name": "AMD"},
            "price": {"amount": 36500, "currency": "INR"},
            "specifications": [
              {"name": "Socket", "value": "AM5"},
              {"name": "L3 Cache", "value": "96MB"}
            ],
            "images": ["https://example.com/7800x3d.webp"]
          }
        }
      }
    }
    </script>
    </head><body></body></html>
    """
    p_next = extract_product_from_html(next_html, "https://example.com/p/7800x3d")
    assert p_next and p_next.extraction_method == "next_data"
    assert p_next.specifications["Socket"] == "AM5"
    assert p_next.base_price == 36500.0

    # 3. Test Shopify .js matrix extraction
    shopify_js = {
        "title": "Wooting 60HE+ Rapid Trigger Keyboard",
        "vendor": "Wooting",
        "price": 1850000,
        "options": [{"name": "Layout"}, {"name": "Switch"}],
        "variants": [
            {"id": 101, "sku": "W60-ANSI-L60", "option1": "ANSI", "option2": "Lekker L60", "price": 1850000, "available": True}
        ],
        "images": ["//cdn.shopify.com/w60he.jpg"],
        "description": "<table><tr><th>Polling Rate</th><td>8000Hz Tachyon</td></tr></table>",
    }
    p_shop = extract_product_from_html("<html></html>", "https://store.example.com/products/wooting-60he", shopify_js=shopify_js)
    assert p_shop and p_shop.extraction_method == "shopify_api"
    assert p_shop.variants[0].price == 18500.0
    assert p_shop.specifications["Polling Rate"] == "8000Hz Tachyon"

    # 4. Test Playwright DOM fallback extraction
    dom_html = """
    <html><body>
      <h1>LG UltraGear 27GR95QE-B</h1>
      <img src="/lg-oled.webp" alt="OLED Monitor" />
      <span class="price">78999</span>
      <table><tr><th>Panel Type</th><td>WOLED 240Hz</td></tr></table>
      <dl><dt>Response Time</dt><dd>0.03ms GtG</dd></dl>
    </body></html>
    """
    p_dom = extract_product_from_html(dom_html, "https://example.com/monitor", from_playwright=True)
    assert p_dom and p_dom.extraction_method == "playwright_dom"
    assert p_dom.specifications["Panel Type"] == "WOLED 240Hz"
    assert p_dom.specifications["Response Time"] == "0.03ms GtG"

    # 5. Test FastAPI endpoints & /docs
    client = TestClient(app)
    assert client.get("/docs").status_code == 200, "/docs failed to render"
    assert client.get("/api/health").json()["engine"] == "zero_ai_waterfall"

    payload = p_jsonld.model_dump(mode="json")
    r_json = client.post("/api/export/json", json=payload)
    assert r_json.status_code == 200 and "attachment" in r_json.headers.get("content-disposition", "")

    r_csv = client.post("/api/export/csv", json=payload)
    assert r_csv.status_code == 200
    assert "product_variants.csv" in r_csv.headers.get("content-disposition", "")
    assert "STRIX-4080-BLK" in r_csv.text and "16GB GDDR6X" in r_csv.text

    r_md = client.post("/api/export/markdown", json=payload)
    assert r_md.status_code == 200 and "ASUS ROG Strix RTX 4080 OC" in r_md.text

    r_hot = client.post("/api/export/highontek", json={"product": payload, "variant_index": 0, "push": False})
    assert r_hot.status_code == 200 and r_hot.json()["staged_payload"]["category"] == "GPU"

    print("ALL_ZERO_AI_SCRAPER_CHECKS_PASSED")


if __name__ == "__main__":
    run()
