import html as html_lib
import json
import re
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urljoin, urlparse, urlunparse

from bs4 import BeautifulSoup
from curl_cffi import requests as curl_requests
from playwright.async_api import async_playwright

from schemas import ProductData, ProductVariant

try:
    from playwright_stealth import stealth_async  # type: ignore
    _STEALTH_V2 = False
except ImportError:
    stealth_async = None
    try:
        from playwright_stealth import Stealth  # type: ignore
        _STEALTH_V2 = True
    except ImportError:
        Stealth = None
        _STEALTH_V2 = False


USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/131.0.0.0 Safari/537.36"
)

NOISE_KEYS = {
    "add to cart", "buy now", "shipping", "delivery", "customer reviews", "ratings",
    "best sellers rank", "date first available", "return policy", "emi", "warranty note",
}


def _clean_text(raw: Any) -> str:
    if raw is None:
        return ""
    text = html_lib.unescape(str(raw))
    if "<" in text and ">" in text:
        text = BeautifulSoup(text, "html.parser").get_text(" ", strip=True)
    return re.sub(r"\s+", " ", text).strip()


def _parse_price(val: Any) -> Optional[float]:
    if val is None or isinstance(val, bool):
        return None
    if isinstance(val, (int, float)):
        return float(val) if val >= 0 else None
    cleaned = re.sub(r"[^\d.]", "", str(val).replace(",", ""))
    if not cleaned:
        return None
    try:
        return float(cleaned)
    except ValueError:
        return None


def _parse_availability(raw: Any) -> Optional[bool]:
    if raw is None:
        return None
    if isinstance(raw, bool):
        return raw
    s = str(raw).lower()
    if any(k in s for k in ("instock", "in_stock", "available", "true")):
        return True
    if any(k in s for k in ("outofstock", "out_of_stock", "soldout", "unavailable", "false")):
        return False
    return None


def _dedupe_urls(urls: List[str], base_url: str) -> List[str]:
    seen = set()
    out: List[str] = []
    for u in urls:
        if not u or str(u).startswith("data:image"):
            continue
        abs_u = urljoin(base_url, str(u).strip())
        low = abs_u.lower()
        if any(skip in low for skip in ("1x1", "pixel", "sprite", "spacer", "blank.gif")):
            continue
        if abs_u not in seen:
            seen.add(abs_u)
            out.append(abs_u)
    return out


def _extract_image_urls_from_obj(img_field: Any, base_url: str) -> List[str]:
    urls: List[str] = []
    if isinstance(img_field, str):
        urls.append(img_field)
    elif isinstance(img_field, list):
        for item in img_field:
            urls.extend(_extract_image_urls_from_obj(item, base_url))
    elif isinstance(img_field, dict):
        for key in ("url", "contentUrl", "src", "large", "original"):
            if img_field.get(key):
                urls.append(str(img_field[key]))
    return _dedupe_urls(urls, base_url)


# ==============================================================================
# DOM Spec Tables & Gallery Extractor (runs in BOTH Tier 1 & Tier 2)
# ==============================================================================

def extract_dom_specs_and_images(soup: BeautifulSoup, source_url: str) -> Tuple[Dict[str, str], List[str], Dict[str, Any]]:
    specs: Dict[str, str] = {}
    meta_info: Dict[str, Any] = {}

    # Meta tags for title / brand / price / description
    og_title = soup.find("meta", property="og:title")
    og_desc = soup.find("meta", property="og:description") or soup.find("meta", attrs={"name": "description"})
    og_img = soup.find("meta", property="og:image")
    price_meta = soup.find("meta", property="product:price:amount") or soup.find("meta", property="og:price:amount")
    curr_meta = soup.find("meta", property="product:price:currency") or soup.find("meta", property="og:price:currency")
    brand_meta = soup.find("meta", property="product:brand") or soup.find("meta", attrs={"name": "brand"})

    h1 = soup.find("h1")
    meta_info["title"] = _clean_text(h1.get_text(" ", strip=True) if h1 else (og_title.get("content") if og_title else (soup.title.get_text(strip=True) if soup.title else "")))
    meta_info["description"] = _clean_text(og_desc.get("content") if og_desc else "")
    meta_info["brand"] = _clean_text(brand_meta.get("content") if brand_meta else "")
    meta_info["price"] = _parse_price(price_meta.get("content")) if price_meta else None
    meta_info["currency"] = _clean_text(curr_meta.get("content")) if curr_meta else None

    # Work on a cloned/stripped soup copy for clean spec & image extraction
    work = BeautifulSoup(str(soup), "html.parser")
    for tag in work.find_all(["nav", "footer", "header", "aside", "script", "style", "svg", "noscript"]):
        tag.decompose()

    # 1. Gallery <img> URLs
    img_candidates: List[str] = []
    if og_img and og_img.get("content"):
        img_candidates.append(og_img["content"])
    for img in work.find_all("img"):
        src = (
            img.get("data-old-hires")
            or img.get("data-zoom-image")
            or img.get("data-src")
            or img.get("src")
            or ""
        ).strip()
        if not src and img.get("srcset"):
            # Pick highest-width srcset candidate if available
            candidates = [c.strip().split(" ")[0] for c in img.get("srcset").split(",") if c.strip()]
            if candidates:
                src = candidates[-1]
        if src:
            img_candidates.append(src)
    images = _dedupe_urls(img_candidates, source_url)[:20]

    def _add_spec(raw_k: str, raw_v: str) -> None:
        k = _clean_text(raw_k).rstrip(":")
        v = _clean_text(raw_v)
        if not k or not v or len(k) < 2 or len(k) > 55 or len(v) > 220:
            return
        if any(noise in k.lower() for noise in NOISE_KEYS):
            return
        if k not in specs:
            specs[k] = v

    # 2. Specification <table> rows
    for table in work.find_all("table"):
        for tr in table.find_all("tr"):
            ths = tr.find_all("th")
            tds = tr.find_all("td")
            if ths and tds:
                _add_spec(ths[0].get_text(" ", strip=True), tds[0].get_text(" ", strip=True))
            elif len(tds) >= 2:
                _add_spec(tds[0].get_text(" ", strip=True), tds[1].get_text(" ", strip=True))

    # 3. Definition lists <dl> <dt> <dd>
    for dl in work.find_all("dl"):
        dts = dl.find_all("dt")
        dds = dl.find_all("dd")
        for dt, dd in zip(dts, dds):
            _add_spec(dt.get_text(" ", strip=True), dd.get_text(" ", strip=True))

    # 4. Key-value <li> items (Amazon detailBullets, manufacturer spec lists)
    for li in work.find_all("li"):
        spans = li.find_all("span", recursive=False)
        if len(spans) == 2:
            _add_spec(spans[0].get_text(" ", strip=True), spans[1].get_text(" ", strip=True))
            continue
        text = _clean_text(li.get_text(" ", strip=True))
        if ":" in text:
            idx = text.find(":")
            if 1 < idx < 45 and not text[:idx].lower().startswith("http"):
                _add_spec(text[:idx], text[idx + 1:])

    # If price still missing, scan explicit price selectors cleanly
    if meta_info["price"] is None:
        price_el = work.select_one(
            "[data-price], [itemprop='price'], .a-price-whole, .Nx9bqj, .price, [class*='selling-price'], [class*='product-price']"
        )
        if price_el:
            p = _parse_price(price_el.get("content") or price_el.get_text(" ", strip=True))
            if p and p > 0:
                meta_info["price"] = p

    return specs, images, meta_info


# ==============================================================================
# Tier 1 Parsers: Shopify .js, Schema.org JSON-LD, Next.js __NEXT_DATA__
# ==============================================================================

def _parse_shopify_js(product_js: Dict[str, Any], source_url: str, dom_specs: Dict[str, str]) -> ProductData:
    options_meta = product_js.get("options") or []
    option_names = [
        (opt.get("name") if isinstance(opt, dict) else str(opt)).lower()
        for opt in options_meta
    ]

    variants: List[ProductVariant] = []
    for v in product_js.get("variants") or []:
        color_name = None
        size_val = None
        opt_values = [v.get("option1"), v.get("option2"), v.get("option3")]
        for idx, opt_val in enumerate(opt_values):
            if not opt_val or str(opt_val).lower() == "default title":
                continue
            opt_label = option_names[idx] if idx < len(option_names) else ""
            if any(k in opt_label for k in ("color", "colour", "finish", "style")):
                color_name = str(opt_val)
            elif any(k in opt_label for k in ("size", "capacity", "edition", "storage", "model")):
                size_val = str(opt_val)
            elif color_name is None:
                color_name = str(opt_val)
            else:
                size_val = str(opt_val)

        raw_price = v.get("price")
        # Shopify .js prices are in integer cents/paise
        price_float = round(float(raw_price) / 100.0, 2) if isinstance(raw_price, (int, float)) else _parse_price(raw_price)
        feat_img = v.get("featured_image")
        v_img = feat_img.get("src") if isinstance(feat_img, dict) else (feat_img if isinstance(feat_img, str) else None)
        if v_img:
            v_img = urljoin(source_url, v_img)

        variants.append(
            ProductVariant(
                sku=str(v["sku"]) if v.get("sku") else (str(v["id"]) if v.get("id") else None),
                color_name=color_name,
                size=size_val,
                price=price_float,
                in_stock=bool(v.get("available")) if v.get("available") is not None else None,
                variant_image_url=v_img,
            )
        )

    raw_desc = product_js.get("description") or product_js.get("body_html") or ""
    specs = dict(dom_specs)
    if raw_desc and "<" in str(raw_desc):
        desc_specs, _, _ = extract_dom_specs_and_images(BeautifulSoup(str(raw_desc), "html.parser"), source_url)
        for k, val in desc_specs.items():
            specs.setdefault(k, val)

    if product_js.get("type"):
        specs.setdefault("Product Type", str(product_js["type"]))

    raw_base_price = product_js.get("price")
    base_price = round(float(raw_base_price) / 100.0, 2) if isinstance(raw_base_price, (int, float)) else (variants[0].price if variants else None)

    images = _dedupe_urls(
        [img.get("src") if isinstance(img, dict) else str(img) for img in (product_js.get("images") or [])],
        source_url,
    )

    return ProductData(
        title=_clean_text(product_js.get("title") or "Untitled Product"),
        brand=_clean_text(product_js.get("vendor")) or None,
        description=_clean_text(raw_desc),
        base_price=base_price,
        currency=None,
        specifications=specs,
        main_images=images,
        variants=variants,
        extraction_method="shopify_api",
        source_url=source_url,
    )


def _collect_json_ld_products(soup: BeautifulSoup) -> List[Dict[str, Any]]:
    products: List[Dict[str, Any]] = []
    for script in soup.find_all("script", attrs={"type": "application/ld+json"}):
        raw = (script.string or script.get_text() or "").strip()
        if not raw:
            continue
        try:
            parsed = json.loads(raw)
        except Exception:
            continue

        queue = parsed if isinstance(parsed, list) else [parsed]
        while queue:
            node = queue.pop(0)
            if not isinstance(node, dict):
                continue
            if isinstance(node.get("@graph"), list):
                queue.extend(node["@graph"])
            node_type = node.get("@type")
            types = [t.lower() for t in (node_type if isinstance(node_type, list) else [node_type]) if t]
            if any(t in ("product", "productgroup") for t in types):
                products.append(node)
    return products


def _parse_json_ld_nodes(nodes: List[Dict[str, Any]], source_url: str, dom_specs: Dict[str, str], dom_images: List[str]) -> Optional[ProductData]:
    if not nodes:
        return None

    # Prefer ProductGroup if present because it holds hasVariant; otherwise first Product
    primary = next((n for n in nodes if "productgroup" in str(n.get("@type", "")).lower()), nodes[0])

    title = _clean_text(primary.get("name"))
    if not title:
        return None

    brand_node = primary.get("brand")
    brand = _clean_text(brand_node.get("name") if isinstance(brand_node, dict) else brand_node) or None
    description = _clean_text(primary.get("description"))

    specs: Dict[str, str] = {}
    for prop in primary.get("additionalProperty") or []:
        if isinstance(prop, dict) and prop.get("name") and prop.get("value") is not None:
            specs[_clean_text(prop["name"])] = _clean_text(prop["value"])

    for extra_key, label in (("sku", "SKU"), ("mpn", "MPN"), ("gtin13", "EAN/GTIN"), ("model", "Model"), ("material", "Material")):
        if primary.get(extra_key):
            specs.setdefault(label, _clean_text(primary[extra_key]))

    for k, v in dom_specs.items():
        specs.setdefault(k, v)

    base_price: Optional[float] = None
    currency: Optional[str] = None
    variants: List[ProductVariant] = []

    def _extract_offer(offer_obj: Any) -> Tuple[Optional[float], Optional[str], Optional[bool]]:
        if isinstance(offer_obj, list) and offer_obj:
            offer_obj = offer_obj[0]
        if not isinstance(offer_obj, dict):
            return None, None, None
        p = _parse_price(offer_obj.get("price") or offer_obj.get("lowPrice") or offer_obj.get("highPrice"))
        c = _clean_text(offer_obj.get("priceCurrency")) or None
        avail = _parse_availability(offer_obj.get("availability"))
        return p, c, avail

    base_price, currency, _ = _extract_offer(primary.get("offers"))

    has_variants = primary.get("hasVariant") or []
    if isinstance(has_variants, dict):
        has_variants = [has_variants]
    for hv in has_variants:
        if not isinstance(hv, dict):
            continue
        vp, vc, vavail = _extract_offer(hv.get("offers"))
        v_imgs = _extract_image_urls_from_obj(hv.get("image"), source_url)
        variants.append(
            ProductVariant(
                sku=_clean_text(hv.get("sku")) or None,
                color_name=_clean_text(hv.get("color")) or None,
                size=_clean_text(hv.get("size")) or None,
                price=vp,
                currency=vc or currency,
                in_stock=vavail,
                variant_image_url=v_imgs[0] if v_imgs else None,
            )
        )

    # Also treat multi-offer nodes as variants if no ProductGroup hasVariant exists
    if not variants and isinstance(primary.get("offers"), list) and len(primary["offers"]) > 1:
        for off in primary["offers"]:
            if not isinstance(off, dict):
                continue
            vp, vc, vavail = _extract_offer(off)
            variants.append(
                ProductVariant(
                    sku=_clean_text(off.get("sku")) or None,
                    color_name=_clean_text(off.get("name")) or None,
                    price=vp,
                    currency=vc or currency,
                    in_stock=vavail,
                )
            )

    if base_price is None and variants:
        base_price = next((v.price for v in variants if v.price is not None), None)
        currency = currency or next((v.currency for v in variants if v.currency), None)

    images = _extract_image_urls_from_obj(primary.get("image"), source_url)
    for di in dom_images:
        if di not in images:
            images.append(di)

    return ProductData(
        title=title,
        brand=brand,
        description=description,
        base_price=base_price,
        currency=currency,
        specifications=specs,
        main_images=images[:20],
        variants=variants,
        extraction_method="json_ld",
        source_url=source_url,
    )


def _walk_for_product_dict(obj: Any, depth: int = 0) -> Optional[Dict[str, Any]]:
    if depth > 7 or not isinstance(obj, (dict, list)):
        return None
    if isinstance(obj, list):
        for el in obj:
            found = _walk_for_product_dict(el, depth + 1)
            if found:
                return found
        return None

    has_title = any(k in obj for k in ("title", "name", "productName"))
    has_rich = any(k in obj for k in ("specifications", "specs", "attributes", "variants", "skus", "price", "sellingPrice"))
    if has_title and has_rich and isinstance(obj.get("title") or obj.get("name") or obj.get("productName"), str):
        return obj

    for key in ("props", "pageProps", "initialState", "product", "productData", "data", "item", "pdp"):
        if key in obj:
            found = _walk_for_product_dict(obj[key], depth + 1)
            if found:
                return found

    for val in obj.values():
        if isinstance(val, (dict, list)):
            found = _walk_for_product_dict(val, depth + 1)
            if found:
                return found
    return None


def _parse_next_or_state_json(state_dict: Dict[str, Any], source_url: str, dom_specs: Dict[str, str], dom_images: List[str], method: str = "next_data") -> Optional[ProductData]:
    prod = _walk_for_product_dict(state_dict)
    if not prod:
        return None

    title = _clean_text(prod.get("title") or prod.get("name") or prod.get("productName"))
    if not title:
        return None

    brand_val = prod.get("brand")
    if isinstance(brand_val, dict):
        brand_val = brand_val.get("name")
    brand = _clean_text(brand_val) or None
    description = _clean_text(prod.get("description") or prod.get("shortDescription"))

    specs: Dict[str, str] = {}
    raw_specs = prod.get("specifications") or prod.get("specs") or prod.get("attributes") or []
    if isinstance(raw_specs, dict):
        for k, v in raw_specs.items():
            if k and v is not None:
                specs[_clean_text(k)] = _clean_text(v)
    elif isinstance(raw_specs, list):
        for entry in raw_specs:
            if isinstance(entry, dict):
                k = entry.get("name") or entry.get("key") or entry.get("label")
                v = entry.get("value") or entry.get("val")
                if k and v is not None:
                    specs[_clean_text(k)] = _clean_text(v)
    for k, v in dom_specs.items():
        specs.setdefault(k, v)

    price_obj = prod.get("price") or prod.get("sellingPrice") or prod.get("finalPrice")
    currency = _clean_text(prod.get("currency")) or None
    if isinstance(price_obj, dict):
        currency = currency or _clean_text(price_obj.get("currency")) or None
        base_price = _parse_price(price_obj.get("value") or price_obj.get("amount") or price_obj.get("final"))
    else:
        base_price = _parse_price(price_obj)

    variants: List[ProductVariant] = []
    for raw_v in (prod.get("variants") or prod.get("skus") or []):
        if not isinstance(raw_v, dict):
            continue
        vp = _parse_price(raw_v.get("price") or raw_v.get("sellingPrice"))
        variants.append(
            ProductVariant(
                sku=_clean_text(raw_v.get("sku") or raw_v.get("id")) or None,
                color_name=_clean_text(raw_v.get("color") or raw_v.get("colorName")) or None,
                size=_clean_text(raw_v.get("size") or raw_v.get("capacity")) or None,
                price=vp,
                currency=currency,
                in_stock=_parse_availability(raw_v.get("inStock") if "inStock" in raw_v else raw_v.get("available")),
                variant_image_url=urljoin(source_url, str(raw_v["image"])) if isinstance(raw_v.get("image"), str) else None,
            )
        )

    images = _extract_image_urls_from_obj(prod.get("images") or prod.get("image") or prod.get("media"), source_url)
    for di in dom_images:
        if di not in images:
            images.append(di)

    return ProductData(
        title=title,
        brand=brand,
        description=description,
        base_price=base_price,
        currency=currency,
        specifications=specs,
        main_images=images[:20],
        variants=variants,
        extraction_method=method,
        source_url=source_url,
    )


def extract_product_from_html(
    html: str,
    source_url: str,
    shopify_js: Optional[Dict[str, Any]] = None,
    intercepted_jsons: Optional[List[Dict[str, Any]]] = None,
    from_playwright: bool = False,
) -> Optional[ProductData]:
    soup = BeautifulSoup(html, "html.parser")
    dom_specs, dom_images, dom_meta = extract_dom_specs_and_images(soup, source_url)

    # 1. Shopify .js Matrix
    if shopify_js and shopify_js.get("title"):
        return _parse_shopify_js(shopify_js, source_url, dom_specs)

    # 2. Schema.org JSON-LD (Product / ProductGroup)
    json_ld_nodes = _collect_json_ld_products(soup)
    json_ld_product = _parse_json_ld_nodes(json_ld_nodes, source_url, dom_specs, dom_images)
    if json_ld_product and (json_ld_product.specifications or json_ld_product.variants or json_ld_product.base_price is not None):
        return json_ld_product

    # 3. Next.js __NEXT_DATA__
    next_tag = soup.find("script", attrs={"id": "__NEXT_DATA__"})
    if next_tag:
        raw_next = (next_tag.string or next_tag.get_text() or "").strip()
        if raw_next:
            try:
                next_json = json.loads(raw_next)
                next_prod = _parse_next_or_state_json(next_json, source_url, dom_specs, dom_images, method="next_data")
                if next_prod:
                    return next_prod
            except Exception:
                pass

    # 4. Playwright Intercepted XHR/Fetch JSON Payloads
    if intercepted_jsons:
        for payload in intercepted_jsons:
            xhr_prod = _parse_next_or_state_json(payload, source_url, dom_specs, dom_images, method="playwright_dom")
            if xhr_prod:
                return xhr_prod

    # 5. Pure DOM Fallback (Playwright rendered or clean static HTML)
    title = (json_ld_product.title if json_ld_product else "") or dom_meta.get("title") or ""
    if not title:
        return None

    return ProductData(
        title=title,
        brand=(json_ld_product.brand if json_ld_product else None) or dom_meta.get("brand") or None,
        description=(json_ld_product.description if json_ld_product else "") or dom_meta.get("description") or "",
        base_price=(json_ld_product.base_price if json_ld_product else None) or dom_meta.get("price"),
        currency=(json_ld_product.currency if json_ld_product else None) or dom_meta.get("currency"),
        specifications=dom_specs,
        main_images=dom_images,
        variants=json_ld_product.variants if json_ld_product else [],
        extraction_method="playwright_dom" if from_playwright else ("json_ld" if json_ld_product else "playwright_dom"),
        source_url=source_url,
    )


def _build_shopify_js_url(url: str) -> Optional[str]:
    parsed = urlparse(url)
    if "/products/" not in parsed.path:
        return None
    clean_path = parsed.path.split(".js")[0].rstrip("/") + ".js"
    return urlunparse((parsed.scheme, parsed.netloc, clean_path, "", "", ""))


def _tier1_curl_fetch(url: str) -> Tuple[Optional[str], Optional[str], Optional[Dict[str, Any]], int]:
    """
    Tier 1 TLS-spoofed HTTP fetch via curl_cffi (impersonate='chrome131').
    Also probes Shopify {product_url}.js if storefront matches Shopify.
    """
    try:
        resp = curl_requests.get(
            url,
            impersonate="chrome131",
            timeout=18,
            allow_redirects=True,
            headers={
                "Accept-Language": "en-IN,en-US;q=0.9,en;q=0.8",
                "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            },
        )
        final_url = str(resp.url or url)
        html = resp.text if resp.status_code < 400 else None
        shopify_data = None

        if html and ("Shopify.shop" in html or "cdn.shopify.com" in html or "/products/" in final_url):
            js_url = _build_shopify_js_url(final_url)
            if js_url:
                try:
                    js_resp = curl_requests.get(js_url, impersonate="chrome131", timeout=12)
                    if js_resp.status_code == 200:
                        shopify_data = js_resp.json()
                except Exception:
                    pass

        return final_url, html, shopify_data, resp.status_code
    except Exception:
        return url, None, None, 0


async def _apply_stealth(page) -> None:
    if stealth_async is not None:
        await stealth_async(page)
    elif _STEALTH_V2 and Stealth is not None:
        await Stealth().apply_stealth_async(page)


async def _tier2_playwright_fetch(url: str) -> Tuple[str, str, List[Dict[str, Any]]]:
    """
    Tier 2 Playwright Stealth Browser + Background XHR/Fetch JSON interception.
    """
    intercepted_jsons: List[Dict[str, Any]] = []

    async with async_playwright() as p:
        browser = await p.chromium.launch(
            headless=True,
            args=["--disable-blink-features=AutomationControlled", "--no-sandbox"],
        )
        context = await browser.new_context(
            user_agent=USER_AGENT,
            viewport={"width": 1440, "height": 900},
            locale="en-IN",
            timezone_id="Asia/Kolkata",
        )
        page = await context.new_page()
        await _apply_stealth(page)

        async def _on_response(res) -> None:
            try:
                ctype = (res.headers.get("content-type") or "").lower()
                if "application/json" in ctype and res.status == 200:
                    text = await res.text()
                    if any(k in text for k in ('"variants"', '"specifications"', '"skus"', '"product"')) and len(text) < 500000:
                        intercepted_jsons.append(json.loads(text))
            except Exception:
                pass

        page.on("response", _on_response)

        try:
            await page.goto(url, wait_until="domcontentloaded", timeout=30000)
            try:
                await page.wait_for_load_state("networkidle", timeout=7000)
            except Exception:
                pass

            await page.evaluate("window.scrollTo(0, document.body.scrollHeight * 0.45)")
            await page.wait_for_timeout(600)
            await page.evaluate("window.scrollTo(0, document.body.scrollHeight * 0.85)")
            await page.wait_for_timeout(600)

            return str(page.url or url), await page.content(), intercepted_jsons
        finally:
            await context.close()
            await browser.close()


async def scrape_product_waterfall(url: str) -> ProductData:
    """
    Fast deterministic 3-Tier Zero-AI Extraction Waterfall:
    - Tier 1: curl_cffi TLS-spoofed fetch -> Shopify .js / Schema.org JSON-LD / __NEXT_DATA__
    - Tier 2: Async Playwright Stealth + XHR/Fetch JSON interception + DOM fallback
    """
    final_url, html, shopify_data, status_code = _tier1_curl_fetch(url)

    if html:
        tier1_product = extract_product_from_html(html, final_url or url, shopify_js=shopify_data, from_playwright=False)
        if tier1_product and (
            tier1_product.extraction_method == "shopify_api"
            or tier1_product.variants
            or len(tier1_product.specifications) >= 3
            or (tier1_product.base_price is not None and tier1_product.title)
        ):
            return tier1_product

    # Escalate to Tier 2 (Playwright Stealth + Network Interception + Full DOM)
    pw_url, pw_html, intercepted_jsons = await _tier2_playwright_fetch(final_url or url)
    tier2_product = extract_product_from_html(
        pw_html,
        pw_url,
        shopify_js=shopify_data,
        intercepted_jsons=intercepted_jsons,
        from_playwright=True,
    )
    if tier2_product:
        return tier2_product

    raise RuntimeError(f"Could not extract structured product data from {url} (HTTP status: {status_code}).")
