import os
import json
import uuid
import socket
import logging
import sys
import argparse
from typing import Dict, Any

import uvicorn
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware

# --- Arguments & Logging ---
parser = argparse.ArgumentParser()
parser.add_argument("--debug", action="store_true", help="Enable debug logging")
args = parser.parse_args()

log_level = logging.DEBUG if args.debug else logging.INFO
logging.basicConfig(level=log_level, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

HOST = "127.0.0.1"
CONFIG_FILE = os.path.expanduser("~/config.json")

def get_free_port():
    for port in range(20000, 30001):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind((HOST, port))
                return port
            except socket.error:
                continue
    raise RuntimeError("No free ports in range 20000-30000")

def load_or_create_config():
    if os.path.exists(CONFIG_FILE):
        try:
            with open(CONFIG_FILE, 'r') as f:
                config = json.load(f)
                return config['port'], config['uuid']
        except Exception as e:
            logger.error(f"Error loading config: {e}")

    port = get_free_port()
    api_uuid = str(uuid.uuid4())
    config = {'port': port, 'uuid': api_uuid}
    try:
        with open(CONFIG_FILE, 'w') as f:
            json.dump(config, f, indent=4)
    except Exception as e:
        logger.error(f"Error saving config: {e}")
    return port, api_uuid

PORT, API_UUID = load_or_create_config()
BASE_URL = f"http://{HOST}:{PORT}/{API_UUID}"

import litellm

# --- FastAPI App ---
app = FastAPI()

@app.middleware("http")
async def security_middleware(request: Request, call_next):
    if args.debug:
        logger.debug(f"Received request: {request.method} {request.url}")

    # Allow OPTIONS for CORS preflight
    if request.method == "OPTIONS":
        return await call_next(request)

    client_host = request.client.host
    if client_host not in ["127.0.0.1", "localhost", "::1"]:
        return JSONResponse(content={"error": "Forbidden: Localhost only"}, status_code=403)

    path = request.url.path
    if not path.startswith(f"/{API_UUID}/") and path != "/":
        return JSONResponse(content={"error": "Unauthorized: Invalid UUID"}, status_code=401)

    return await call_next(request)

# Important: add CORSMiddleware after other middlewares to ensure it's processed properly
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
async def root():
    return {"status": "ok", "base_url": BASE_URL}

@app.post(f"/{API_UUID}/litellm/completion")
async def litellm_completion(body: Dict):
    try:
        # Run acompletion. It supports model, messages, api_key, api_base, etc.
        response = await litellm.acompletion(**body)
        # Handle both Pydantic v1 and v2 responses
        if hasattr(response, 'model_dump'):
            return response.model_dump()
        if hasattr(response, 'dict'):
            return response.dict()
        return response
    except Exception as e:
        logger.error(f"LiteLLM completion error: {str(e)}")
        return JSONResponse(content={"error": str(e)}, status_code=500)


if __name__ == "__main__":
    print(f"\n🚀 StringLOM Proxy started!")
    print(f"🔗 Base URL: {BASE_URL}\n")
    uvicorn.run(app, host=HOST, port=PORT, log_level="warning")
