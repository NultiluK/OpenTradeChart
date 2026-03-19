from __future__ import annotations

from fastapi import APIRouter, HTTPException

from backend.models.schemas import BacktestConfig, BacktestResult

router = APIRouter(prefix="/api/backtest", tags=["backtest"])


@router.post("/run")
async def run_backtest(config: BacktestConfig) -> dict:
    raise HTTPException(501, "Backtest not implemented yet")


@router.get("/results/{task_id}")
async def get_result(task_id: str) -> BacktestResult:
    raise HTTPException(501, "Backtest not implemented yet")


@router.get("/results")
async def list_results() -> list[BacktestResult]:
    raise HTTPException(501, "Backtest not implemented yet")


@router.delete("/results/{task_id}")
async def delete_result(task_id: str):
    raise HTTPException(501, "Backtest not implemented yet")
