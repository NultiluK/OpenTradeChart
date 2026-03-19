from __future__ import annotations

from fastapi import APIRouter, HTTPException

from backend.drawing import store as drawing_store
from backend.models.schemas import DrawingSaveRequest

router = APIRouter(prefix="/api/drawings", tags=["drawings"])


@router.get("/{symbol:path}")
async def get_drawings(symbol: str):
    return drawing_store.load_drawings(symbol)


@router.post("/{symbol:path}")
async def save_drawings(symbol: str, req: DrawingSaveRequest):
    drawings = [d.model_dump() for d in req.drawings]
    drawing_store.save_drawings(symbol, drawings)
    return {"status": "ok", "count": len(drawings)}


@router.delete("/{symbol:path}/{drawing_id}")
async def delete_drawing(symbol: str, drawing_id: str):
    deleted = drawing_store.delete_drawing(symbol, drawing_id)
    if not deleted:
        raise HTTPException(404, "Drawing not found")
    return {"status": "ok"}


@router.get("")
async def list_symbols_with_drawings():
    return drawing_store.list_symbols_with_drawings()
