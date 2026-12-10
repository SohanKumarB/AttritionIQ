from __future__ import annotations

from typing import Any

from pydantic import BaseModel, Field, model_validator


class PredictionRequest(BaseModel):
    employee_number: int | None = Field(default=None, ge=1)
    features: dict[str, Any] | None = None

    @model_validator(mode="after")
    def require_one_input_mode(self):
        if (self.employee_number is None) == (self.features is None):
            raise ValueError("Provide exactly one of employee_number or features.")
        return self
