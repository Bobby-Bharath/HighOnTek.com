from typing import Dict, List, Optional
from pydantic import BaseModel, Field


class ProductVariant(BaseModel):
    sku: Optional[str] = None
    color_name: Optional[str] = None
    size: Optional[str] = None
    price: Optional[float] = None
    currency: Optional[str] = None
    in_stock: Optional[bool] = None
    variant_image_url: Optional[str] = None


class ProductData(BaseModel):
    title: str
    brand: Optional[str] = None
    description: str = ""
    base_price: Optional[float] = None
    currency: Optional[str] = None
    specifications: Dict[str, str] = Field(default_factory=dict)
    main_images: List[str] = Field(default_factory=list)
    variants: List[ProductVariant] = Field(default_factory=list)
    extraction_method: str = "playwright_dom"
    source_url: str


class ScrapeJsonRequest(BaseModel):
    input_mode: str = "url"
    url: Optional[str] = None
    product_name: Optional[str] = None
    serp_api_key: Optional[str] = None
