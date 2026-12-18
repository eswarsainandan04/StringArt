# Main FastAPI Application Entrypoint
import sys
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from config import settings
from api.router import api_router
from fastapi import Response




# Ensure safe UTF-8 output on Windows terminal
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

app = FastAPI(
    title=settings.APP_NAME,
    debug=settings.DEBUG,
    docs_url="/docs",
    redoc_url="/redoc",
)

from services.storage import storage



from fastapi import Request, HTTPException, status
from fastapi.responses import RedirectResponse, FileResponse, Response

# Dynamic Unified Storage Gateway (Local & S3 Modes)
@app.api_route("/storage/{file_path:path}", methods=["GET", "HEAD"])
async def dynamic_storage_handler(file_path: str, request: Request):
    """
    Unified storage gateway for Local & S3 modes:
    - If S3 mode is active:
        * HEAD: Queries S3 head_object and returns 200 OK with Content-Length and Content-Type.
        * GET: Generates fresh SigV4 presigned URL and returns 307 Redirect directly to S3 cloud.
    - If Local mode is active:
        * Serves file directly from local storage directory with FileResponse.
    """
    clean_key = storage.extract_key(file_path)

    if storage.is_s3:
        info = storage.get_file_info(clean_key)
        if not info:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"File '{clean_key}' not found in S3 cloud storage.",
            )

        if request.method == "HEAD":
            return Response(
                status_code=200,
                headers={
                    "Content-Length": str(info["size"]),
                    "Content-Type": info["content_type"],
                    "Accept-Ranges": "bytes",
                },
            )

        # 307 Redirect directly to fresh 7-day presigned S3 SigV4 URL
        presigned_url = storage.get_url(clean_key, request)
        return RedirectResponse(
            url=presigned_url,
            status_code=status.HTTP_307_TEMPORARY_REDIRECT,
        )

    # Local mode
    local_path = storage.get_local_path(clean_key)
    if not local_path.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"File '{clean_key}' not found in local storage.",
        )

    if request.method == "HEAD":
        return Response(
            status_code=200,
            headers={
                "Content-Length": str(local_path.stat().st_size),
                "Content-Type": "application/pdf" if local_path.suffix == ".pdf" else "application/octet-stream",
                "Accept-Ranges": "bytes",
            },
        )

    return FileResponse(
        str(local_path),
        media_type="application/pdf" if local_path.suffix == ".pdf" else None,
    )

# Mount standalone PDF viewer static directory
viewer_dir = Path(__file__).resolve().parent / "viewer"
if viewer_dir.exists():
    app.mount("/viewer", StaticFiles(directory=str(viewer_dir)), name="viewer")

@app.get("/favicon.ico", include_in_schema=False)
async def favicon():
    return Response(status_code=204)

# Enable CORS for React Native / Expo / Web
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include API routes
app.include_router(api_router, prefix="/api")


@app.get("/")
async def root():
    return {
        "message": f"Welcome to {settings.APP_NAME}",
        "docs": "/docs",
    }
