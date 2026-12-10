import os
import base64
from pathlib import Path

backend_dir = Path(__file__).resolve().parent

# Read the Base64-encoded model from Render's secret files.
encoded_path = Path(
    os.getenv(
        "ATTRITIONIQ_MODEL_B64_PATH",
        "/etc/secrets/attrition_model.joblib.b64"
    )
)

if not encoded_path.exists():
    raise FileNotFoundError(f"Model secret file not found: {encoded_path}")

# Restore the original Joblib model.
model_path = Path("/tmp/attrition_model.joblib")
model_path.write_bytes(
    base64.b64decode(encoded_path.read_text().strip())
)

# Tell the application where the restored model is located.
os.environ["ATTRITIONIQ_MODEL_PATH"] = str(model_path)

# Start FastAPI.
import uvicorn

uvicorn.run(
    "app.main:app",
    host="0.0.0.0",
    port=int(os.environ.get("PORT", "10000"))
)
