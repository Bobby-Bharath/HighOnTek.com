import os
import uuid
from pathlib import Path
from typing import Dict, List, Optional, Tuple
from urllib.parse import urlparse

import httpx


TEMP_UPLOAD_DIR = Path(__file__).resolve().parent / ".tmp_lens_images"
TEMP_UPLOAD_DIR.mkdir(exist_ok=True)

PREFERRED_ECOMMERCE_DOMAINS = (
    "amazon.",
    "flipkart.",
    "mdcomputers.",
    "vedantcomputers.",
    "primeabgb.",
    "asus.com",
    "msi.com",
    "gigabyte.com",
    "nvidia.com",
    "amd.com",
    "corsair.com",
    "logitech",
    "razer.com",
    "lg.com",
    "samsung.com",
    "newegg.com",
    "bestbuy.com",
)


def _validate_http_url(url: str) -> str:
    cleaned = (url or "").strip()
    parsed = urlparse(cleaned)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise ValueError("Please enter a valid http:// or https:// product URL.")
    return cleaned


def _pick_best_product_url(urls: List[str]) -> Optional[str]:
    if not urls:
        return None
    for domain in PREFERRED_ECOMMERCE_DOMAINS:
        for u in urls:
            if domain in u.lower():
                return u
    return urls[0]


async def _search_openserp(query: str, openserp_url: str) -> Optional[str]:
    base = openserp_url.rstrip("/")
    async with httpx.AsyncClient(timeout=18.0) as client:
        resp = await client.get(
            f"{base}/mega/search",
            params={"text": query, "engines": "google,bing,duckduckgo", "limit": 8},
        )
        resp.raise_for_status()
        urls = [r.get("url") for r in resp.json().get("results", []) if r.get("url")]
        return _pick_best_product_url(urls)


async def _search_serp_or_serper(query: str, serp_api_key: str) -> Optional[str]:
    """
    Supports both Serper.dev (POST) and SerpApi.com (GET) using SERP_API_KEY.
    """
    errors: List[str] = []
    async with httpx.AsyncClient(timeout=15.0) as client:
        # Attempt Serper.dev
        try:
            resp = await client.post(
                "https://google.serper.dev/search",
                headers={"X-API-KEY": serp_api_key, "Content-Type": "application/json"},
                json={"q": query, "gl": "in", "hl": "en", "num": 8},
            )
            if resp.status_code == 200:
                urls = [item.get("link") for item in resp.json().get("organic", []) if item.get("link")]
                best = _pick_best_product_url(urls)
                if best:
                    return best
        except Exception as exc:
            errors.append(f"Serper: {exc}")

        # Attempt SerpApi.com
        try:
            resp = await client.get(
                "https://serpapi.com/search.json",
                params={"q": query, "engine": "google", "gl": "in", "hl": "en", "api_key": serp_api_key},
            )
            resp.raise_for_status()
            urls = [item.get("link") for item in resp.json().get("organic_results", []) if item.get("link")]
            best = _pick_best_product_url(urls)
            if best:
                return best
        except Exception as exc:
            errors.append(f"SerpApi: {exc}")

    if errors:
        raise RuntimeError(" | ".join(errors))
    return None


async def _reverse_search_google_lens(image_url: str, serp_api_key: str) -> Optional[str]:
    """
    Calls SerpApi Google Lens API (engine=google_lens&type=visual_matches) with a reachable image URL.
    """
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.get(
            "https://serpapi.com/search.json",
            params={
                "engine": "google_lens",
                "type": "visual_matches",
                "url": image_url,
                "hl": "en",
                "api_key": serp_api_key,
            },
        )
        resp.raise_for_status()
        data = resp.json()
        matches = data.get("visual_matches", []) or data.get("exact_matches", [])
        links = [m.get("link") for m in matches if m.get("link")]
        return _pick_best_product_url(links)


def stage_temp_image_for_lens(image_bytes: bytes, mime_type: str) -> str:
    ext = ".png" if "png" in (mime_type or "") else (".webp" if "webp" in (mime_type or "") else ".jpg")
    filename = f"{uuid.uuid4().hex}{ext}"
    (TEMP_UPLOAD_DIR / filename).write_bytes(image_bytes)
    return filename


async def resolve_target_url(
    input_mode: str,
    url: Optional[str] = None,
    product_name: Optional[str] = None,
    image_bytes: Optional[bytes] = None,
    image_mime: Optional[str] = None,
    image_url: Optional[str] = None,
    serp_api_key: Optional[str] = None,
) -> Tuple[str, List[str]]:
    """
    Pure zero-AI URL resolver supporting:
    - url: Direct Product URL
    - name: Product Name via SERP_API_KEY (SerpApi / Serper) or optional OPENSERP_URL
    - photo: Reverse image lookup via SerpApi Google Lens API (SERP_API_KEY)
    """
    warnings: List[str] = []
    mode = (input_mode or "url").strip().lower()
    effective_serp = (serp_api_key or os.getenv("SERP_API_KEY") or "").strip()
    openserp_url = (os.getenv("OPENSERP_URL") or "").strip()

    if mode == "url":
        return _validate_http_url(url or ""), warnings

    if mode == "name":
        query = (product_name or "").strip()
        if not query:
            raise ValueError("Please enter a Product Name to search.")

        if openserp_url:
            try:
                found = await _search_openserp(f"{query} specifications", openserp_url)
                if found:
                    return found, warnings
            except Exception as exc:
                warnings.append(f"OpenSERP unavailable ({exc}).")

        if not effective_serp:
            raise ValueError(
                "SERP_API_KEY (SerpApi or Serper) is missing in backend/.env. "
                "Add SERP_API_KEY to resolve Product Names automatically, or switch to the Product Link tab."
            )

        found = await _search_serp_or_serper(query, effective_serp)
        if not found:
            raise ValueError(f"No matching product URLs found for '{query}'.")
        return found, warnings

    if mode == "photo":
        if not effective_serp:
            raise ValueError(
                "SERP_API_KEY is required for SerpApi Google Lens reverse image search. "
                "Add SERP_API_KEY in backend/.env or the API Key bar."
            )

        lens_url = (image_url or "").strip()
        if not lens_url:
            if not image_bytes:
                raise ValueError("Please upload a product photo or enter an image URL.")
            public_base = (os.getenv("PUBLIC_BASE_URL") or "").strip().rstrip("/")
            if public_base:
                fname = stage_temp_image_for_lens(image_bytes, image_mime or "image/jpeg")
                lens_url = f"{public_base}/api/temp-images/{fname}"
            else:
                raise ValueError(
                    "SerpApi Google Lens requires a publicly accessible image URL. "
                    "Either paste an Image URL in the Upload Photo tab or set PUBLIC_BASE_URL in .env for local file uploads."
                )

        found = await _reverse_search_google_lens(lens_url, effective_serp)
        if not found:
            raise ValueError("Google Lens returned no matching product URLs for this image.")
        return found, warnings

    raise ValueError(f"Unsupported input_mode '{input_mode}'. Expected 'url', 'name', or 'photo'.")
