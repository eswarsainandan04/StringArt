import os
import uuid
import shutil
import base64
from typing import Optional, List, Dict, Any
from pathlib import Path
from datetime import datetime
from fastapi import APIRouter, Depends, Form, File, UploadFile, HTTPException, status, Request, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy import text

import io
from PIL import Image

from database import get_db
from api.deps import get_current_user
from config import settings
from services.storage import storage, build_base_url
from services.remove_background import process_circular_subject
from services.string_generation import StringGeneration
from services.script_generation import generate_manual_script_pdf
from services.speech_generation import generate_and_save_speech

router = APIRouter()
my_arts_router = APIRouter(tags=["My Arts"])

ALLOWED_EXTENSIONS = {"jpg", "jpeg", "png", "webp"}


class CreateArtRequest(BaseModel):
    art_name: str = Field(..., min_length=1, max_length=200, description="Name of the string art project")


@router.post("/create", status_code=status.HTTP_201_CREATED)
def create_art(
    payload: CreateArtRequest,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user_id = current_user["user_id"]
    cleaned_name = payload.art_name.strip()

    if not cleaned_name:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Art name cannot be empty.",
        )

    # Check if art_name already exists in database table arts
    existing_art = db.execute(
        text("""
            SELECT 1 FROM arts 
            WHERE user_id = :user_id 
              AND LOWER(TRIM(art_name)) = LOWER(:art_name)
        """),
        {"user_id": user_id, "art_name": cleaned_name}
    ).fetchone()

    if existing_art:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This Name is already existed",
        )

    # Generate art_{UUID} as requested
    art_id = f"art_{uuid.uuid4()}"

    query = text("""
        INSERT INTO arts (
            art_id, 
            user_id, 
            art_name, 
            lines, 
            thread, 
            image_url, 
            created_at, 
            updated_at
        ) 
        VALUES (
            :art_id, 
            :user_id, 
            :art_name, 
            NULL, 
            NULL, 
            NULL, 
            CURRENT_TIMESTAMP, 
            CURRENT_TIMESTAMP
        )
        RETURNING 
            art_id, 
            user_id, 
            art_name, 
            lines, 
            thread, 
            image_url, 
            created_at, 
            updated_at;
    """)

    result = db.execute(
        query,
        {
            "art_id": art_id,
            "user_id": user_id,
            "art_name": cleaned_name,
        },
    ).mappings().first()

    db.commit()

    if not result:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to create art project in database.",
        )

    created_at_val = result["created_at"]
    created_at_str = created_at_val.isoformat() if created_at_val else None

    return {
        "art_id": result["art_id"],
        "user_id": str(result["user_id"]),
        "art_name": result["art_name"],
        "lines": result["lines"],
        "thread": result["thread"],
        "image_url": result["image_url"],
        "created_at": created_at_str,
    }


@router.post("/image-upload", status_code=status.HTTP_200_OK)
async def upload_art_image(
    request: Request,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user_id_str = str(current_user["user_id"])
    content_type = request.headers.get("content-type", "").lower()

    print("\n" + "=" * 65)
    print(f"[IMAGE UPLOAD REQUEST] User: {user_id_str}")
    print(f"   Content-Type: {content_type}")

    art_id: str | None = None
    contents: bytes | None = None
    filename: str | None = None

    # Support application/json (base64 payload - 100% reliable for React Native Android/iOS)
    if "application/json" in content_type:
        try:
            body = await request.json()
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid JSON body: {str(e)}",
            )
        art_id = body.get("art_id")
        filename = body.get("filename")
        base64_data = body.get("image_base64") or body.get("image_data") or ""

        if not base64_data:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Missing 'image_base64' in JSON body.",
            )

        # Strip optional data URI prefix if present (e.g. data:image/jpeg;base64,...)
        if "," in base64_data:
            base64_data = base64_data.split(",", 1)[1]

        try:
            contents = base64.b64decode(base64_data)
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Failed to decode base64 image data: {str(e)}",
            )

    # Support multipart/form-data (FormData payload)
    elif "multipart/form-data" in content_type:
        try:
            form = await request.form()
        except Exception as e:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Failed to parse multipart form data: {str(e)}",
            )
        art_id = form.get("art_id")
        uploaded_file = form.get("file")

        if not uploaded_file:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Missing 'file' field in multipart form data.",
            )

        filename = getattr(uploaded_file, "filename", None)
        contents = await uploaded_file.read()

    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported Content-Type: '{content_type}'. Must be application/json or multipart/form-data.",
        )

    if not art_id or not str(art_id).strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="'art_id' is required.",
        )
    art_id = str(art_id).strip()

    if not contents or len(contents) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Image file content is empty (0 bytes).",
        )

    # Automatically detect real image format from binary magic bytes or filename
    ext = None
    if contents.startswith(b"\xff\xd8\xff"):
        ext = "jpg"
    elif contents.startswith(b"\x89PNG\r\n\x1a\n"):
        ext = "png"
    elif contents[:4] == b"RIFF" and len(contents) >= 12 and contents[8:12] == b"WEBP":
        ext = "webp"
    elif filename and "." in filename:
        raw_ext = filename.split(".")[-1].lower()
        ext = "jpg" if raw_ext == "jpeg" else raw_ext

    if not ext or ext not in ALLOWED_EXTENSIONS:
        ext = "jpg"

    # 2. Check art project ownership in database
    verify_query = text("""
        SELECT art_id, art_name FROM arts
        WHERE art_id = :art_id AND user_id = :user_id
    """)
    art_record = db.execute(verify_query, {
        "art_id": art_id,
        "user_id": user_id_str,
    }).mappings().first()

    if not art_record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Art project '{art_id}' not found or does not belong to you.",
        )

    # 3. Filename and Key: images/{user_id}/{art_id}.{ext}
    filename_on_disk = f"{art_id}.{ext}"
    image_key = f"images/{user_id_str}/{filename_on_disk}"
    mime_type = f"image/{'jpeg' if ext == 'jpg' else ext}"

    # 4. Upload bytes to storage (Local Disk or S3 Cloud)
    try:
        full_image_url = storage.upload_bytes(
            key=image_key,
            data=contents,
            content_type=mime_type,
            request=request,
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to write image file: {str(e)}",
        )

    # 5. Update database record with full URL
    update_query = text("""
        UPDATE arts
        SET image_url = :image_url, updated_at = CURRENT_TIMESTAMP
        WHERE art_id = :art_id AND user_id = :user_id
        RETURNING art_id, art_name, image_url;
    """)

    updated = db.execute(update_query, {
        "image_url": full_image_url,
        "art_id": art_id,
        "user_id": user_id_str,
    }).mappings().first()

    db.commit()

    print(f"[IMAGE STORED] Key: {image_key}")
    print(f"   Size: {len(contents)} bytes")
    print(f"   Full Image URL: {full_image_url}")
    print("=" * 65 + "\n")

    return {
        "art_id": updated["art_id"],
        "art_name": updated["art_name"],
        "image_url": updated["image_url"],
    }





class GenerateArtRequest(BaseModel):
    art_id: str = Field(..., description="Project art ID")
    lines: Optional[int] = Field(3500, description="String art lines count (3500-5000)")
    nails: Optional[int] = Field(240, description="Nails / Pins count (200-500)")
    thread: Optional[str] = Field("0.16 mm", description="Thread thickness")
    pan_x: float = Field(0.0, description="Horizontal drag pan coordinate in UI")
    pan_y: float = Field(0.0, description="Vertical drag pan coordinate in UI")
    scale: float = Field(1.0, description="Pinch zoom scale factor in UI")
    canvas_size: float = Field(340.0, description="Diameter of circular canvas hoop in UI")
    displayed_width: Optional[float] = Field(None, description="Width of image displayed in UI")
    displayed_height: Optional[float] = Field(None, description="Height of image displayed in UI")


@router.post("/generate", status_code=status.HTTP_200_OK)
def generate_circular_string_art(
    payload: GenerateArtRequest,
    request: Request,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user_id_str = str(current_user["user_id"])
    art_id = payload.art_id.strip()

    nails_val = payload.nails if payload.nails is not None else 240
    nails_val = max(200, min(500, int(nails_val)))

    print("\n" + "=" * 65)
    print(f"[GENERATE ART REQUEST] User: {user_id_str} | Art: {art_id}")
    print(f"   Lines: {payload.lines} | Nails: {nails_val} | Thread: {payload.thread}")
    print(f"   Pan: ({payload.pan_x:.1f}, {payload.pan_y:.1f}) | Scale: {payload.scale:.2f} | CanvasSize: {payload.canvas_size:.1f}")

    # 0. Get current wallet balance for response info (preview generation is free; credit is deducted on unlock)
    credit_row = db.execute(
        text("SELECT wallet FROM credits WHERE user_id = :user_id"),
        {"user_id": user_id_str}
    ).fetchone()
    current_wallet = credit_row[0] if credit_row and credit_row[0] is not None else 0

    # 1. Verify project ownership in DB
    verify_query = text("""
        SELECT art_id, art_name, image_url, lines, nails, thread, is_unlock
        FROM arts
        WHERE art_id = :art_id AND user_id = :user_id
    """)
    art_record = db.execute(verify_query, {
        "art_id": art_id,
        "user_id": user_id_str,
    }).mappings().first()

    if not art_record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Art project '{art_id}' not found or does not belong to you.",
        )

    # 2. Locate source image in active storage (S3 cloud or Local filesystem)
    source_image_input = None
    raw_db_image = art_record.get("image_url")
    if raw_db_image and "/canvas/" not in str(raw_db_image):
        source_image_input = storage.read_image(raw_db_image)

    if not source_image_input:
        orig_key = storage.find_art_original_image(user_id_str, art_id)
        if orig_key:
            source_image_input = storage.read_image(orig_key)

    if not source_image_input:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"No image found for art project '{art_id}'. Please upload an image first.",
        )

    # 3. Process circular subject removal onto light grey composite (using u2net)
    try:
        processed_pil, _ = process_circular_subject(
            image_input=source_image_input,
            pan_x=payload.pan_x,
            pan_y=payload.pan_y,
            scale=payload.scale,
            canvas_size=payload.canvas_size,
            target_size=800,
            bg_color=(237, 237, 237),  # light grey #EDEDED
            model_name="u2net_human_seg",
            generate_svg=False,
        )
    except Exception as e:
        print(f"[ERROR] Background removal failed: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to process image and remove background: {str(e)}",
        )

    # 4. Save background-removed canvas image to active storage (S3 cloud or Local)
    canvas_buf = io.BytesIO()
    processed_pil.save(canvas_buf, format="PNG")
    canvas_key = f"images/{user_id_str}/canvas/{art_id}.png"
    full_canvas_url = storage.save_bytes(
        key=canvas_key,
        data=canvas_buf.getvalue(),
        content_type="image/png",
        request=request,
    )

    # 5. Generate CNC G-Code using StringGeneration module
    try:
        gcode_content = StringGeneration(
            image=processed_pil,
            lines=payload.lines or 3500,
            thread=payload.thread or "0.16 mm",
            user_id=user_id_str,
            art_id=art_id,
            num_pins=nails_val,
        )
    except Exception as e:
        print(f"[ERROR] String generation / G-Code failed: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to generate G-Code pattern: {str(e)}",
        )

    # Save G-code to active storage
    gcode_key = f"gcode/{user_id_str}/{art_id}.nc"
    full_gcode_url = storage.save_text(
        key=gcode_key,
        text_content=gcode_content,
        content_type="text/plain; charset=utf-8",
        request=request,
    )

    # 6. Update database record with canvas_url, gcode_url, lines, nails, thread, and keep is_unlock=False
    # (Manual script PDF, Voice generation, and Credit deduction are deferred until Unlock)
    current_image_url = art_record.get("image_url")
    if not current_image_url or "/canvas/" in str(current_image_url):
        # Restore original uploaded photo URL if it was previously overwritten
        orig_key = storage.find_art_original_image(user_id_str, art_id)
        if orig_key:
            current_image_url = storage.get_url(orig_key, request)
        else:
            current_image_url = full_canvas_url

    update_query = text("""
        UPDATE arts
        SET image_url = :image_url,
            canvas_url = :canvas_url,
            gcode_url = :gcode_url,
            lines = :lines,
            nails = :nails,
            thread = :thread,
            is_unlock = FALSE,
            updated_at = CURRENT_TIMESTAMP
        WHERE art_id = :art_id AND user_id = :user_id
        RETURNING art_id, art_name, lines, nails, thread, image_url, canvas_url, gcode_url, script_url, is_unlock;
    """)

    updated = db.execute(update_query, {
        "image_url": current_image_url,
        "canvas_url": full_canvas_url,
        "gcode_url": full_gcode_url,
        "lines": payload.lines,
        "nails": nails_val,
        "thread": payload.thread,
        "art_id": art_id,
        "user_id": user_id_str,
    }).mappings().first()

    db.commit()

    print(f"[ART PREVIEW GENERATED SUCCESSFULLY - NOT YET UNLOCKED]")
    print(f"   Canvas URL: {full_canvas_url}")
    print(f"   G-Code URL: {full_gcode_url}")
    print(f"   Nails: {nails_val} | Lines: {payload.lines}")
    print(f"   Wallet Unchanged: {current_wallet} credits remaining")
    print("=" * 65 + "\n")

    return {
        "art_id": updated["art_id"],
        "art_name": updated["art_name"],
        "image_url": updated["image_url"],
        "canvas_image_url": full_canvas_url,
        "lines": updated["lines"],
        "nails": updated.get("nails") or nails_val,
        "thread": updated["thread"],
        "gcode_url": full_gcode_url,
        "gcode": gcode_content,
        "script_url": None,
        "is_unlock": False,
        "is_completed": False,
        "wallet": current_wallet,
    }


class UnlockArtRequest(BaseModel):
    art_id: str = Field(..., description="Project art ID to unlock")


@router.post("/unlock", status_code=status.HTTP_200_OK)
def unlock_art_project(
    payload: UnlockArtRequest,
    request: Request,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Unlocks a generated string art project:
    1. Checks wallet has at least 1 credit and deducts 1 credit atomically.
    2. Generates Manual Weaving PDF booklet and stores in active storage.
    3. Decodes G-code and compiles speech JSON steps into database voice table.
    4. Sets is_unlock = True and script_url in arts database table.
    """
    user_id_str = str(current_user["user_id"])
    art_id = payload.art_id.strip()

    print("\n" + "=" * 65)
    print(f"[UNLOCK ART REQUEST] User: {user_id_str} | Art: {art_id}")

    # 1. Verify project ownership in DB
    verify_query = text("""
        SELECT art_id, art_name, lines, nails, thread, image_url, canvas_url, gcode_url, script_url, stringart_url, is_unlock
        FROM arts
        WHERE art_id = :art_id AND user_id = :user_id;
    """)
    art_record = db.execute(verify_query, {
        "art_id": art_id,
        "user_id": user_id_str,
    }).mappings().first()

    if not art_record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Art project '{art_id}' not found or does not belong to you.",
        )

    nails_val = art_record.get("nails") or 240

    # If already unlocked, return existing details directly
    if art_record.get("is_unlock"):
        credit_row = db.execute(
            text("SELECT wallet FROM credits WHERE user_id = :user_id"),
            {"user_id": user_id_str}
        ).fetchone()
        wallet_val = credit_row[0] if credit_row and credit_row[0] is not None else 0
        gcode_content = storage.read_text(f"gcode/{user_id_str}/{art_id}.nc")
        db_stringart_url = _format_url(art_record.get("stringart_url"), request)
        if not db_stringart_url:
            stringart_key = f"images/{user_id_str}/stringart/{art_id}.png"
            if storage.file_exists(stringart_key):
                db_stringart_url = storage.get_url(stringart_key, request)
        return {
            "status": "success",
            "message": "Art project is already unlocked.",
            "art_id": art_id,
            "art_name": art_record["art_name"],
            "lines": art_record["lines"],
            "nails": nails_val,
            "thread": art_record["thread"],
            "image_url": art_record["image_url"],
            "canvas_image_url": _format_url(art_record.get("canvas_url"), request),
            "stringart_url": db_stringart_url,
            "gcode_url": _format_url(art_record.get("gcode_url"), request),
            "gcode": gcode_content,
            "script_url": _format_url(art_record.get("script_url"), request),
            "is_unlock": True,
            "is_completed": True,
            "wallet": wallet_val,
        }

    # 2. Check wallet credit balance
    credit_row = db.execute(
        text("SELECT wallet FROM credits WHERE user_id = :user_id"),
        {"user_id": user_id_str}
    ).fetchone()
    current_wallet = credit_row[0] if credit_row and credit_row[0] is not None else 0
    if current_wallet < 1:
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail="Insufficient credits. You need at least 1 credit to unlock this art project.",
        )

    # 3. Locate G-code content in storage
    gcode_content = storage.read_text(f"gcode/{user_id_str}/{art_id}.nc")
    if not gcode_content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No G-Code pattern found for this art project. Please generate preview first.",
        )

    # 4. Deduct 1 credit atomically from wallet
    deduct_result = db.execute(
        text("""
            UPDATE credits 
            SET wallet = wallet - 1,
                updated_at = CURRENT_TIMESTAMP
            WHERE user_id = :user_id AND wallet >= 1
            RETURNING wallet;
        """),
        {"user_id": user_id_str}
    ).fetchone()

    if not deduct_result:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail="Insufficient credits. You need at least 1 credit to unlock this art project.",
        )
    remaining_wallet = deduct_result[0]

    # 5. Generate Manual Weaving PDF Script booklet
    full_script_url = None
    try:
        full_script_url = generate_manual_script_pdf(
            gcode_input=gcode_content,
            user_id=user_id_str,
            art_id=art_id,
            art_name=art_record["art_name"],
            num_pins=nails_val,
            thread_type=art_record.get("thread") or "0.16 mm",
            request=request,
        )
    except Exception as e:
        print(f"[WARNING] Could not generate manual script PDF: {e}")

    # 6. Generate Voice Assistant Speech JSON & save to database voice table
    try:
        generate_and_save_speech(
            db=db,
            user_id=user_id_str,
            art_id=art_id,
            gcode_text=gcode_content,
            num_pins=nails_val,
        )
    except Exception as e:
        print(f"[WARNING] Could not generate voice speech: {e}")

    # 7. Resolve generated stringart PNG image URL from storage
    stringart_url = None
    stringart_key = f"images/{user_id_str}/stringart/{art_id}.png"
    if storage.file_exists(stringart_key):
        stringart_url = storage.get_url(stringart_key, request)
    else:
        clean_raw = art_id[4:] if art_id.startswith("art_") else art_id
        alt_key = f"images/{user_id_str}/stringart/{clean_raw}.png"
        if storage.file_exists(alt_key):
            stringart_url = storage.get_url(alt_key, request)

    # 8. Update database: set is_unlock = True, script_url, and stringart_url
    update_query = text("""
        UPDATE arts
        SET is_unlock = TRUE,
            script_url = :script_url,
            stringart_url = :stringart_url,
            updated_at = CURRENT_TIMESTAMP
        WHERE art_id = :art_id AND user_id = :user_id
        RETURNING art_id, art_name, lines, nails, thread, image_url, canvas_url, gcode_url, script_url, stringart_url, is_unlock;
    """)
    updated = db.execute(update_query, {
        "script_url": full_script_url,
        "stringart_url": stringart_url,
        "art_id": art_id,
        "user_id": user_id_str,
    }).mappings().first()
    db.commit()

    saved_stringart_url = _format_url(updated.get("stringart_url"), request) or stringart_url

    print(f"[ART UNLOCKED SUCCESSFULLY]")
    print(f"   Art ID: {art_id} | is_unlock: True")
    print(f"   StringArt PNG URL: {saved_stringart_url}")
    print(f"   Script PDF URL: {full_script_url}")
    print(f"   Nails: {nails_val}")
    print(f"   Remaining Wallet: {remaining_wallet}")
    print("=" * 65 + "\n")

    return {
        "status": "success",
        "message": "Art project unlocked successfully.",
        "art_id": updated["art_id"],
        "art_name": updated["art_name"],
        "lines": updated["lines"],
        "nails": updated.get("nails") or nails_val,
        "thread": updated["thread"],
        "image_url": updated["image_url"],
        "canvas_image_url": _format_url(updated.get("canvas_url"), request),
        "stringart_url": saved_stringart_url,
        "gcode_url": _format_url(updated.get("gcode_url"), request),
        "gcode": gcode_content,
        "script_url": full_script_url,
        "is_unlock": True,
        "is_completed": True,
        "wallet": remaining_wallet,
    }


class ResetArtRequest(BaseModel):
    art_id: str = Field(..., description="Project art ID to reset")


@router.post("/reset", status_code=status.HTTP_200_OK)
def reset_art_project(
    payload: ResetArtRequest,
    request: Request,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Resets the art project:
    1. Deletes generated circular canvas image at storage/images/{user_id}/canvas/{art_id}.*
    2. Deletes generated CNC G-Code at storage/gcode/{user_id}/{art_id}.nc
    3. Restores and loads the original uploaded photo at storage/images/{user_id}/{art_id}.*
    4. Updates database image_url back to the original photo.
    """
    user_id_str = str(current_user["user_id"])
    art_id = payload.art_id.strip()

    print("\n" + "=" * 65)
    print(f"[RESET ART REQUEST] User: {user_id_str} | Art: {art_id}")

    # 1. Verify project ownership in DB
    verify_query = text("""
        SELECT art_id, art_name, image_url
        FROM arts
        WHERE art_id = :art_id AND user_id = :user_id
    """)
    art_record = db.execute(verify_query, {
        "art_id": art_id,
        "user_id": user_id_str,
    }).mappings().first()

    if not art_record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Art project '{art_id}' not found or does not belong to you.",
        )

    # 2. Delete generated canvas, gcode, and script PDF via storage
    deleted_canvas = []
    if storage.delete_file(f"images/{user_id_str}/canvas/{art_id}.png"):
        deleted_canvas.append(f"{art_id}.png")
    storage.delete_file(f"images/{user_id_str}/canvas/{art_id}.jpg")

    deleted_gcode = []
    if storage.delete_file(f"gcode/{user_id_str}/{art_id}.nc"):
        deleted_gcode.append(f"{art_id}.nc")

    storage.delete_file(f"scripts/{user_id_str}/{art_id}.pdf")

    # Delete stringart preview image from storage
    storage.delete_file(f"images/{user_id_str}/stringart/{art_id}.png")
    storage.delete_file(f"images/{user_id_str}/stringart/{art_id}.jpg")
    clean_raw = art_id[4:] if art_id.startswith("art_") else art_id
    storage.delete_file(f"images/{user_id_str}/stringart/{clean_raw}.png")

    # 3. Locate original photo in active storage
    original_image_url = None
    orig_key = storage.find_art_original_image(user_id_str, art_id)
    if orig_key:
        original_image_url = storage.get_url(orig_key, request)

    # 4. Update database (clear canvas_url, gcode_url, script_url, stringart_url, and reset is_unlock to False)
    update_query = text("""
        UPDATE arts
        SET image_url = :image_url,
            canvas_url = NULL,
            gcode_url = NULL,
            script_url = NULL,
            stringart_url = NULL,
            is_unlock = FALSE,
            updated_at = CURRENT_TIMESTAMP
        WHERE art_id = :art_id AND user_id = :user_id
        RETURNING art_id, art_name, image_url;
    """)
    db.execute(update_query, {
        "image_url": original_image_url,
        "art_id": art_id,
        "user_id": user_id_str,
    })

    # Clean up associated voice speech records if any
    try:
        db.execute(
            text("DELETE FROM voice WHERE art_id = :art_id AND user_id = :user_id"),
            {"art_id": art_id, "user_id": user_id_str}
        )
    except Exception:
        pass

    db.commit()
    print(f"   [RESTORED ORIGINAL IMAGE URL] {original_image_url}")

    print(f"[RESET COMPLETED SUCCESSFULLY]")
    print("=" * 65 + "\n")

    return {
        "message": "Reset completed successfully.",
        "art_id": art_id,
        "image_url": original_image_url,
        "deleted_canvas_files": deleted_canvas,
        "deleted_gcode_files": deleted_gcode,
    }


class RegenerateArtRequest(BaseModel):
    art_id: str = Field(..., description="Project art ID to regenerate")
    lines: Optional[int] = Field(3500, description="String art lines count (3500-5000)")
    nails: Optional[int] = Field(None, description="Nails / Pins count (200-500)")


@router.post("/regenerate", status_code=status.HTTP_200_OK)
def regenerate_art_project(
    payload: RegenerateArtRequest,
    request: Request,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Regenerates the art project G-Code and string art pattern:
    1. Deletes the existing CNC G-Code and manual script PDF.
    2. Retrieves the existing canvas image from storage.
    3. Retrieves modified lines from request payload.
    4. Passes the canvas image and lines to the StringGeneration module.
    5. Saves new CNC G-Code, updates script PDF, and updates database columns.
    """
    user_id_str = str(current_user["user_id"])
    art_id = payload.art_id.strip()

    # 1. Verify project ownership in DB
    verify_query = text("""
        SELECT art_id, art_name, image_url, lines, nails, thread, is_unlock
        FROM arts
        WHERE art_id = :art_id AND user_id = :user_id
    """)
    art_record = db.execute(verify_query, {
        "art_id": art_id,
        "user_id": user_id_str,
    }).mappings().first()

    if not art_record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Art project '{art_id}' not found or does not belong to you.",
        )

    # 2. Extract Lines and Nails from payload (fallback to existing DB value)
    lines_val = payload.lines if payload.lines is not None else (art_record["lines"] or 3500)
    existing_nails = art_record.get("nails") or 240
    nails_val = payload.nails if payload.nails is not None else existing_nails
    nails_val = max(200, min(500, int(nails_val)))
    existing_thread = art_record["thread"] or "0.16 mm"

    print("\n" + "=" * 65)
    print(f"[REGENERATE ART REQUEST] User: {user_id_str} | Art: {art_id}")
    print(f"   Lines: {lines_val} | Nails: {nails_val} | Thread: {existing_thread}")

    # 3. Step 1: Delete existing G-Code and script PDF from storage
    deleted_gcode = []
    if storage.delete_file(f"gcode/{user_id_str}/{art_id}.nc"):
        deleted_gcode.append(f"{art_id}.nc")
    storage.delete_file(f"scripts/{user_id_str}/{art_id}.pdf")

    # 4. Step 2: Get the canvas image from active storage
    canvas_key = f"images/{user_id_str}/canvas/{art_id}.png"
    canvas_pil = storage.read_image(canvas_key)
    if not canvas_pil:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"No canvas image found for art project '{art_id}'. Please generate the art first.",
        )
    canvas_pil = canvas_pil.convert("RGB")

    # 5. Step 4: Generate new G-code
    try:
        gcode_content = StringGeneration(
            image=canvas_pil,
            lines=lines_val,
            thread=existing_thread,
            user_id=user_id_str,
            art_id=art_id,
            num_pins=nails_val,
        )
    except Exception as e:
        print(f"[ERROR] String generation / G-Code failed during regenerate: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to regenerate G-Code pattern: {str(e)}",
        )

    # Save G-code to active storage
    gcode_key = f"gcode/{user_id_str}/{art_id}.nc"
    full_gcode_url = storage.save_text(
        key=gcode_key,
        text_content=gcode_content,
        content_type="text/plain; charset=utf-8",
        request=request,
    )
    full_canvas_url = storage.get_url(canvas_key, request)

    # 6. Generate Manual Weaving PDF Script in-memory & save to active storage
    full_script_url = None
    try:
        full_script_url = generate_manual_script_pdf(
            gcode_input=gcode_content,
            user_id=user_id_str,
            art_id=art_id,
            art_name=art_record["art_name"],
            num_pins=nails_val,
            thread_type=existing_thread,
            request=request,
        )
    except Exception as e:
        print(f"[WARNING] Could not generate manual script PDF: {e}")

    # 7b. Generate Voice Assistant Speech JSON & save to database voice table
    try:
        generate_and_save_speech(
            db=db,
            user_id=user_id_str,
            art_id=art_id,
            gcode_text=gcode_content,
            num_pins=nails_val,
        )
    except Exception as e:
        db.rollback()
        print(f"[WARNING] Could not generate voice speech: {e}")

    # 8. Update database record with new lines, canvas_url, gcode_url, script_url, stringart_url
    # Ensure image_url retains original uploaded photo
    current_image_url = art_record.get("image_url")
    if not current_image_url or "/canvas/" in str(current_image_url):
        orig_key = storage.find_art_original_image(user_id_str, art_id)
        if orig_key:
            current_image_url = storage.get_url(orig_key, request)
        else:
            current_image_url = full_canvas_url

    stringart_url = None
    stringart_key = f"images/{user_id_str}/stringart/{art_id}.png"
    if storage.file_exists(stringart_key):
        stringart_url = storage.get_url(stringart_key, request)
    else:
        clean_raw = art_id[4:] if art_id.startswith("art_") else art_id
        alt_key = f"images/{user_id_str}/stringart/{clean_raw}.png"
        if storage.file_exists(alt_key):
            stringart_url = storage.get_url(alt_key, request)

    update_query = text("""
        UPDATE arts
        SET lines = :lines,
            nails = :nails,
            image_url = :image_url,
            canvas_url = :canvas_url,
            gcode_url = :gcode_url,
            script_url = :script_url,
            stringart_url = :stringart_url,
            updated_at = CURRENT_TIMESTAMP
        WHERE art_id = :art_id AND user_id = :user_id
        RETURNING art_id, art_name, lines, nails, thread, image_url, canvas_url, gcode_url, script_url, stringart_url, is_unlock;
    """)

    updated = db.execute(update_query, {
        "image_url": current_image_url,
        "canvas_url": full_canvas_url,
        "gcode_url": full_gcode_url,
        "script_url": full_script_url,
        "stringart_url": stringart_url,
        "lines": lines_val,
        "nails": nails_val,
        "art_id": art_id,
        "user_id": user_id_str,
    }).mappings().first()

    db.commit()

    saved_stringart_url = _format_url(updated.get("stringart_url"), request) or stringart_url

    print(f"[ART REGENERATED SUCCESSFULLY]")
    print(f"   Canvas URL: {full_canvas_url}")
    print(f"   G-Code URL: {full_gcode_url}")
    print(f"   StringArt PNG URL: {saved_stringart_url}")
    if full_script_url:
        print(f"   Script PDF URL: {full_script_url}")
    print(f"   Lines: {lines_val} | Nails: {nails_val}")
    print("=" * 65 + "\n")

    return {
        "art_id": updated["art_id"],
        "art_name": updated["art_name"],
        "image_url": updated["image_url"],
        "canvas_image_url": full_canvas_url,
        "stringart_url": saved_stringart_url,
        "lines": updated["lines"],
        "nails": updated.get("nails") or nails_val,
        "thread": updated["thread"],
        "gcode_url": full_gcode_url,
        "gcode": gcode_content,
        "script_url": full_script_url,
        "is_unlock": bool(updated.get("is_unlock")),
    }


# =========================================================================
# 5. MY ARTS & DELETE ENDPOINTS (Merged from art_view.py & arts_delete.py)
# =========================================================================

def _format_url(url_val: Optional[str], request: Request) -> Optional[str]:
    """Ensures storage URLs resolve with valid SigV4 signatures or current request host."""
    if not url_val:
        return None
    # In S3 mode, always generate a fresh presigned URL to guarantee it never expires after 7 days
    if storage.is_s3:
        clean_key = storage.extract_key(url_val)
        return storage.get_url(clean_key, request)

    # Local mode
    if url_val.startswith(("http://", "https://")):
        return url_val
    base_url = build_base_url(request)
    clean_val = "/" + url_val.lstrip("/")
    return f"{base_url}{clean_val}"


@my_arts_router.get("/my-arts", status_code=status.HTTP_200_OK)
def get_my_arts(
    request: Request,
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Fetch all user arts partitioned into Completed and Pending tabs.
    Directly queries database columns (image_url, canvas_url, gcode_url, script_url).
    """
    user_id_str = str(current_user["user_id"])

    # Query all asset URLs directly from arts database table
    query = text("""
        SELECT 
            art_id, 
            user_id, 
            art_name, 
            lines, 
            nails,
            thread, 
            image_url, 
            canvas_url,
            gcode_url,
            script_url,
            stringart_url,
            is_unlock,
            created_at, 
            updated_at
        FROM arts
        WHERE user_id = :user_id
        ORDER BY created_at DESC;
    """)

    rows = db.execute(query, {"user_id": user_id_str}).mappings().all()

    completed_list: List[Dict[str, Any]] = []
    pending_list: List[Dict[str, Any]] = []

    for r in rows:
        art_id = str(r["art_id"])

        raw_image_url = r.get("image_url")
        raw_canvas_url = r.get("canvas_url")
        raw_gcode_url = r.get("gcode_url")
        raw_script_url = r.get("script_url")
        is_unlock_val = bool(r.get("is_unlock"))

        # Fallback check for legacy arts before database column migration
        if not raw_gcode_url and storage.file_exists(f"gcode/{user_id_str}/{art_id}.nc"):
            raw_gcode_url = storage.get_url(f"gcode/{user_id_str}/{art_id}.nc", request)
            raw_canvas_url = raw_canvas_url or storage.get_url(f"images/{user_id_str}/canvas/{art_id}.png", request)
            db.execute(text("""
                UPDATE arts 
                SET gcode_url = :g, canvas_url = :c 
                WHERE art_id = :aid
            """), {"g": raw_gcode_url, "c": raw_canvas_url, "aid": art_id})
            db.commit()

        has_gcode = bool(raw_gcode_url)
        is_completed = is_unlock_val and has_gcode

        # Fallback: auto-generate script PDF if missing for completed art
        if is_completed and not raw_script_url:
            if storage.file_exists(f"scripts/{user_id_str}/{art_id}.pdf"):
                raw_script_url = storage.get_url(f"scripts/{user_id_str}/{art_id}.pdf", request)
            else:
                try:
                    gcode_text = storage.read_text(f"gcode/{user_id_str}/{art_id}.nc")
                    if gcode_text:
                        raw_script_url = generate_manual_script_pdf(
                            gcode_input=gcode_text,
                            user_id=user_id_str,
                            art_id=art_id,
                            art_name=r.get("art_name") or "String Art",
                            num_pins=r.get("nails") or 240,
                            request=request,
                        )
                except Exception as e:
                    print(f"[WARNING] Could not auto-generate missing script PDF: {e}")

            if raw_script_url:
                db.execute(text("""
                    UPDATE arts 
                    SET script_url = :s 
                    WHERE art_id = :aid
                """), {"s": raw_script_url, "aid": art_id})
                db.commit()

        # Format full URLs for client consumption
        formatted_image_url = _format_url(raw_image_url, request)
        formatted_canvas_url = _format_url(raw_canvas_url, request)
        formatted_gcode_url = _format_url(raw_gcode_url, request)
        formatted_script_url = _format_url(raw_script_url, request)

        # Display image: Completed arts prioritize canvas preview, pending arts show original
        display_img = formatted_canvas_url if (has_gcode and formatted_canvas_url) else formatted_image_url

        # Read G-code content for completed arts using storage service
        gcode_content: Optional[str] = None
        raw_stringart_url = r.get("stringart_url")
        formatted_stringart_url = _format_url(raw_stringart_url, request)
        if has_gcode:
            gcode_content = storage.read_text(f"gcode/{user_id_str}/{art_id}.nc")
        if is_completed and not formatted_stringart_url:
            stringart_key = f"images/{user_id_str}/stringart/{art_id}.png"
            if storage.file_exists(stringart_key):
                formatted_stringart_url = storage.get_url(stringart_key, request)

        created_at_val = r.get("created_at")
        if created_at_val:
            created_at_str = created_at_val.isoformat() if hasattr(created_at_val, "isoformat") else str(created_at_val)
        else:
            created_at_str = None

        art_data = {
            "art_id": art_id,
            "user_id": user_id_str,
            "art_name": r.get("art_name") or "Untitled",
            "lines": r.get("lines") or 3500,
            "nails": r.get("nails") or 240,
            "thread": r.get("thread") or "0.16 mm",
            "image_url": display_img,
            "canvas_image_url": formatted_canvas_url,
            "stringart_url": formatted_stringart_url,
            "gcode_url": formatted_gcode_url,
            "gcode": gcode_content,
            "script_url": formatted_script_url,
            "is_unlock": is_unlock_val,
            "has_gcode": has_gcode,
            "is_completed": is_completed,
            "status": "completed" if is_completed else "pending",
            "created_at": created_at_str,
        }

        if is_completed:
            completed_list.append(art_data)
        else:
            pending_list.append(art_data)

    return {
        "status": "success",
        "completed": completed_list,
        "pending": pending_list,
    }


class DeleteArtRequest(BaseModel):
    art_id: Optional[str] = None


@my_arts_router.delete("/delete-art", status_code=status.HTTP_200_OK)
async def delete_art(
    request: Request,
    art_id: Optional[str] = Query(None, description="Project art ID to delete"),
    current_user: dict = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Deletes an art project by art_id:
    1. Removes database record: DELETE FROM arts WHERE art_id=:art_id AND user_id=:user_id
    2. Deletes uploaded image, canvas preview, CNC G-code, and script PDF via StorageService (Local or S3)
    """
    user_id_str = str(current_user["user_id"])

    # Resolve target_art_id from query parameter or raw json body fallback
    target_art_id: Optional[str] = art_id
    if not target_art_id:
        try:
            body = await request.json()
            if isinstance(body, dict):
                target_art_id = body.get("art_id")
        except Exception:
            pass

    if not target_art_id or not str(target_art_id).strip():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="'art_id' parameter is required for deletion.",
        )

    clean_art_id = str(target_art_id).strip()

    print("\n" + "=" * 65)
    print(f"[DELETE ART REQUEST] User: {user_id_str} | Art ID: {clean_art_id}")

    # 1. Verify existence and ownership in database
    verify_query = text("""
        SELECT art_id, art_name, user_id, image_url, canvas_url, gcode_url, script_url
        FROM arts
        WHERE art_id = :art_id AND user_id = :user_id;
    """)
    art_row = db.execute(verify_query, {
        "art_id": clean_art_id,
        "user_id": user_id_str,
    }).mappings().first()

    if not art_row:
        print(f"   [ERROR] Art '{clean_art_id}' not found for user {user_id_str}")
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Art project '{clean_art_id}' not found or does not belong to you.",
        )

    art_name = art_row.get("art_name") or clean_art_id

    # 2. Delete any explicit file URLs stored in DB columns
    for col in ("image_url", "canvas_url", "gcode_url", "script_url"):
        val = art_row.get(col)
        if val:
            try:
                storage.delete_file(val)
            except Exception as e:
                print(f"   [STORAGE DELETE] Could not delete {col} ({val}): {e}")

    # 3. Delete all associated files from storage (Local Disk or S3 Cloud)
    # Includes: original photo, canvas, stringart, gcode, scripts
    deleted_files = storage.delete_art_files(user_id_str, clean_art_id)

    # 4. Explicitly guarantee stringart file(s) are removed from storage
    clean_raw = clean_art_id[4:] if clean_art_id.startswith("art_") else clean_art_id
    id_variants = list(dict.fromkeys([clean_art_id, f"art_{clean_raw}", clean_raw]))
    for var_id in id_variants:
        for ext in ("png", "jpg", "jpeg", "webp"):
            stringart_key = f"images/{user_id_str}/stringart/{var_id}.{ext}"
            try:
                if storage.delete_file(stringart_key):
                    if "stringart" not in deleted_files:
                        deleted_files["stringart"] = []
                    if stringart_key not in deleted_files["stringart"]:
                        deleted_files["stringart"].append(stringart_key)
            except Exception as e:
                print(f"   [STORAGE DELETE] Error deleting stringart key {stringart_key}: {e}")

    print(f"   [STORAGE DELETED] Files removed: {deleted_files}")

    # 5. Clean up associated voice assistant records from database
    try:
        delete_voice_query = text("""
            DELETE FROM voice
            WHERE art_id = :art_id AND user_id = :user_id;
        """)
        db.execute(delete_voice_query, {
            "art_id": clean_art_id,
            "user_id": user_id_str,
        })
    except Exception as e:
        print(f"   [DB VOICE CLEANUP] Error deleting voice record: {e}")

    # 6. Delete database record from arts table
    delete_query = text("""
        DELETE FROM arts
        WHERE art_id = :art_id AND user_id = :user_id;
    """)
    db.execute(delete_query, {
        "art_id": clean_art_id,
        "user_id": user_id_str,
    })
    db.commit()

    print(f"   [DB DELETED] Record '{clean_art_id}' removed from arts table.")
    print(f"[DELETE ART COMPLETED SUCCESSFULLY]")
    print("=" * 65 + "\n")

    return {
        "success": True,
        "message": f"Artwork '{art_name}' deleted successfully.",
        "art_id": clean_art_id,
        "deleted_files": deleted_files,
    }




