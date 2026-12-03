"""Pydantic request models for the API."""

from __future__ import annotations

from pydantic import BaseModel, Field


class QueryRequest(BaseModel):
    sql: str = Field(..., min_length=1, max_length=20000)
    limit: int | None = Field(default=None, ge=1, le=500)
