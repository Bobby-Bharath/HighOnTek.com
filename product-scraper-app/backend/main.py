import json
import os
from typing import Optional

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from exporter import render_product_csv, render_product_markdown, to_highontek_inventory_payload
from resolver import TEMP_UPLOAD_DIR, resolve_target_url
from schemas import ProductData, ScrapeJsonRequest
from scraper import scrape_product_waterfall

load_dotenv()

app = FastAPI(
    title="Zero-AI Product Data Scraper & Exporter",
    description="Pure-Python 3-Tier Deterministic Product Scraper (curl_cffi + JSON-LD/Next.js/Shopify + Playwright Stealth)",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://localhost:5174",
        "http://localhost:3000",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:5174",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Scraper-Warnings", "Content-Disposition"],
)


@app.get("/api/health")
async def health_check():
    return {
        "status": "ok",
        "engine": "zero_ai_waterfall",
        "serp_configured": bool(os.getenv("SERP_API_KEY")),
        "openserp_url": os.getenv("OPENSERP_URL") or None,
        "highontek_api_url": os.getenv("HIGHONTEK_API_URL", "http://localhost:8080"),
    }


@app.get("/api/temp-images/{filename}")
async def serve_temp_lens_image(filename: str):
    safe_name = os.path.basename(filename)
    path = TEMP_UPLOAD_DIR / safe_name
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Image not found")
    return FileResponse(path)


@app.post("/api/scrape", response_model=ProductData)
async def scrape_product(request: Request, response: Response):
    """
    Accepts JSON or multipart/form-data supporting three zero-AI input modes:
    - url (Direct Product URL)
    - name (Product Name via SERP_API_KEY or OPENSERP_URL)
    - photo (Product Photo Upload / URL via SerpApi Google Lens API)
    """
    content_type = (request.headers.get("content-type") or "").lower()

    input_mode = "url"
    url: Optional[str] = None
    product_name: Optional[str] = None
    serp_api_key: Optional[str] = None
    image_url: Optional[str] = None
    image_bytes: Optional[bytes] = None
    image_mime: Optional[str] = None

    if "multipart/form-data" in content_type or "application/x-www-form-urlencoded" in content_type:
        form = await request.form()
        input_mode = str(form.get("input_mode") or "url")
        url = str(form.get("url")) if form.get("url") else None
        product_name = str(form.get("product_name")) if form.get("product_name") else None
        serp_api_key = str(form.get("serp_api_key")) if form.get("serp_api_key") else None
        image_url = str(form.get("image_url")) if form.get("image_url") else None

        upload = form.get("image") or form.get("file")
        if upload is not None and hasattr(upload, "read"):
            image_bytes = await upload.read()
            image_mime = getattr(upload, "content_type", "image/jpeg") or "image/jpeg"
            if form.get("input_mode") is None:
                input_mode = "photo"
    else:
        raw_body = await request.json()
        parsed = ScrapeJsonRequest.model_validate(raw_body)
        input_mode = parsed.input_mode or ("name" if parsed.product_name and not parsed.url else "url")
        url = parsed.url
        product_name = parsed.product_name
        serp_api_key = parsed.serp_api_key

    try:
        resolved_url, warnings = await resolve_target_url(
            input_mode=input_mode,
            url=url,
            product_name=product_name,
            image_bytes=image_bytes,
            image_mime=image_mime,
            image_url=image_url,
            serp_api_key=serp_api_key,
        )

        product = await scrape_product_waterfall(resolved_url)
        if warnings:
            response.headers["X-Scraper-Warnings"] = " | ".join(warnings)
        return product
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Scrape failed: {exc}") from exc


@app.post("/api/export/json")
async def export_json(product: ProductData):
    content = json.dumps(product.model_dump(mode="json"), indent=2, ensure_ascii=False)
    return Response(
        content=content,
        media_type="application/json",
        headers={"Content-Disposition": 'attachment; filename="product_data.json"'},
    )


@app.post("/api/export/csv")
async def export_csv(product: ProductData):
    csv_content = render_product_csv(product)
    return Response(
        content=csv_content,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="product_variants.csv"'},
    )


@app.post("/api/export/markdown")
async def export_markdown(product: ProductData):
    md_content = render_product_markdown(product)
    return Response(
        content=md_content,
        media_type="text/markdown; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="product_verification.md"'},
    )


@app.post("/api/export/highontek")
async def export_or_push_highontek(request: Request):
    body = await request.json()
    product = ProductData.model_validate(body.get("product") or body)
    variant_index = int(body.get("variant_index", -1))
    push = bool(body.get("push", False))
    highontek_base = (body.get("highontek_url") or os.getenv("HIGHONTEK_API_URL") or "http://localhost:8080").rstrip("/")

    payload = to_highontek_inventory_payload(product, variant_index=variant_index)
    if not push:
        return {"staged_payload": payload}

    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            res = await client.post(f"{highontek_base}/api/admin/items", json=payload)
            res.raise_for_status()
            return {"pushed": True, "created_item": res.json(), "staged_payload": payload}
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Failed to push staged item to HighOnTek at {highontek_base}: {exc}",
        ) from exc
