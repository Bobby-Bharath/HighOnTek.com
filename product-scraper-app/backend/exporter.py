import csv
import io
from typing import Any, Dict, List

from schemas import ProductData


def render_product_csv(product: ProductData) -> str:
    """
    Flattens product variants and specifications into a downloadable CSV table.
    """
    spec_keys: List[str] = list(product.specifications.keys())
    fieldnames = [
        "title",
        "brand",
        "sku",
        "color_name",
        "size",
        "price",
        "currency",
        "in_stock",
        "variant_image_url",
        "extraction_method",
        "source_url",
    ] + [f"spec_{k}" for k in spec_keys]

    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=fieldnames)
    writer.writeheader()

    spec_row = {f"spec_{k}": product.specifications.get(k, "") for k in spec_keys}

    if product.variants:
        for v in product.variants:
            row = {
                "title": product.title,
                "brand": product.brand or "",
                "sku": v.sku or "",
                "color_name": v.color_name or "",
                "size": v.size or "",
                "price": v.price if v.price is not None else (product.base_price if product.base_price is not None else ""),
                "currency": v.currency or product.currency or "",
                "in_stock": "" if v.in_stock is None else str(v.in_stock),
                "variant_image_url": v.variant_image_url or (product.main_images[0] if product.main_images else ""),
                "extraction_method": product.extraction_method,
                "source_url": product.source_url,
                **spec_row,
            }
            writer.writerow(row)
    else:
        row = {
            "title": product.title,
            "brand": product.brand or "",
            "sku": "",
            "color_name": "",
            "size": "",
            "price": product.base_price if product.base_price is not None else "",
            "currency": product.currency or "",
            "in_stock": "",
            "variant_image_url": product.main_images[0] if product.main_images else "",
            "extraction_method": product.extraction_method,
            "source_url": product.source_url,
            **spec_row,
        }
        writer.writerow(row)

    return output.getvalue()


def render_product_markdown(product: ProductData) -> str:
    base_curr = product.currency or ""
    base_price_str = f"{base_curr} {product.base_price:,.2f}".strip() if product.base_price is not None else "N/A"
    lines = [
        f"# {product.title}",
        "",
        f"- **Brand:** {product.brand or 'N/A'}",
        f"- **Price:** {base_price_str}",
        f"- **Extraction Method:** `{product.extraction_method}`",
        f"- **Source URL:** {product.source_url}",
        "",
        "## Description",
        product.description or "_No description extracted._",
        "",
        "## Specifications",
        "| Attribute | Value |",
        "| :--- | :--- |",
    ]

    if product.specifications:
        for k, v in product.specifications.items():
            lines.append(f"| {str(k).replace('|', '\\|')} | {str(v).replace('|', '\\|')} |")
    else:
        lines.append("| _None extracted_ | — |")

    if product.variants:
        lines.extend([
            "",
            "## Variants",
            "| SKU | Color | Size | Price | In Stock | Image |",
            "| :--- | :--- | :--- | :--- | :--- | :--- |",
        ])
        for v in product.variants:
            p_str = f"{v.currency or product.currency or ''} {v.price:,.2f}".strip() if v.price is not None else "—"
            stock_str = "In Stock" if v.in_stock is True else ("Out of Stock" if v.in_stock is False else "Unknown")
            img_str = f"[img]({v.variant_image_url})" if v.variant_image_url else "—"
            lines.append(
                f"| {v.sku or '—'} | {v.color_name or '—'} | {v.size or '—'} | {p_str} | {stock_str} | {img_str} |"
            )

    if product.main_images:
        lines.extend(["", "## Extracted Product Images"])
        for idx, url in enumerate(product.main_images, start=1):
            lines.append(f"{idx}. {url}")

    lines.append("")
    return "\n".join(lines)


def _infer_highontek_category(text: str) -> str:
    t = text.lower()
    if any(k in t for k in ("rtx", "gtx", "radeon", "geforce", "graphics card", "gddr")):
        return "GPU"
    if any(k in t for k in ("ryzen", "core i", "core ultra", "processor", "threadripper")):
        return "CPU"
    if any(k in t for k in ("motherboard", "x670", "b650", "z790", "b760")):
        return "MOTHERBOARD"
    if any(k in t for k in ("ddr5", "ddr4", "memory kit", "ram")):
        return "RAM"
    if any(k in t for k in ("nvme", "ssd", "solid state")):
        return "STORAGE"
    if any(k in t for k in ("monitor", "ultragear", "oled", "240hz", "360hz")):
        return "MONITOR"
    if any(k in t for k in ("power supply", "psu", "80+ gold", "80 plus")):
        return "PSU"
    if any(k in t for k in ("headphone", "dac", "amp", "iem", "audio")):
        return "AUDIO"
    if any(k in t for k in ("chassis", "cabinet", "mid-tower", "pc case")):
        return "CHASSIS"
    if any(k in t for k in ("mouse", "keyboard", "headset", "controller")):
        return "PERIPHERALS"
    return "GPU"


def to_highontek_inventory_payload(product: ProductData, variant_index: int = -1) -> Dict[str, Any]:
    specs_dict = {
        str(k).lower().replace(" ", "_"): str(v)
        for k, v in (product.specifications or {}).items()
        if k and v
    }

    title = product.title
    images = list(product.main_images or [])
    price_val = product.base_price
    sku = ""

    if 0 <= variant_index < len(product.variants):
        v = product.variants[variant_index]
        parts = [p for p in (v.color_name, v.size) if p]
        if parts:
            title = f"{product.title} ({' / '.join(parts)})"
        if v.price is not None:
            price_val = v.price
        if v.sku:
            sku = v.sku
        if v.variant_image_url and v.variant_image_url not in images:
            images.insert(0, v.variant_image_url)

    msrp = int(round(price_val)) if price_val and price_val > 0 else 0
    if (product.currency or "").upper() == "USD" and msrp > 0:
        msrp = int(round(msrp * 86))

    suggested_asking = int(round(msrp * 0.72)) if msrp > 0 else 0
    category = _infer_highontek_category(f"{title} {' '.join(specs_dict.keys())}")

    return {
        "title": title,
        "brand": product.brand or "Verified Hardware",
        "category": category,
        "sku": sku or f"HOT-SCR-{abs(hash(title)) % 9000 + 1000}",
        "status": "STAGED",
        "original_msrp": msrp,
        "asking_price": suggested_asking,
        "min_price": int(round(suggested_asking * 0.92)) if suggested_asking > 0 else 0,
        "thumbnail": images[0] if images else "",
        "images": images,
        "specs": specs_dict,
        "wear_notes": "",
        "stress_test_badge": "",
        "inspection_report": {},
        "package_checklist": [],
        "bill_type": "NONE",
        "packaging_type": "CUSTOM_ANTISTATIC_PACK",
    }
