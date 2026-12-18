import os
import io
import shutil
from pathlib import Path
from typing import Optional, Dict, Any, List, Union
from fastapi import Request
from PIL import Image
import boto3
from botocore.exceptions import ClientError
from botocore.config import Config

from config import settings


def build_base_url(request: Optional[Request] = None) -> str:
    """Builds base URL dynamically from Request, or falls back to settings host/port."""
    if request:
        forwarded_host = request.headers.get("x-forwarded-host")
        forwarded_proto = request.headers.get("x-forwarded-proto")
        if forwarded_host:
            scheme = forwarded_proto or "https"
            return f"{scheme}://{forwarded_host}".rstrip("/")
        return str(request.base_url).rstrip("/")
    return f"http://{settings.HOST if settings.HOST != '0.0.0.0' else 'localhost'}:{settings.PORT}".rstrip("/")


class StorageService:
    """
    Unified Production Storage Service.
    Supports both local filesystem and S3-compatible cloud storage (AWS S3, Supabase, Cloudflare R2).
    Switched purely via .env:
        S3_MODE=local or S3_MODE=s3
        S3_ENDPOINT=storage (for local) or https://<s3-endpoint> (for cloud)

    Endpoints NEVER need to know whether files reside in S3 or local disk.
    All saving, reading, listing, and deleting is routed dynamically.
    """

    def __init__(self):
        self.mode = (getattr(settings, "S3_MODE", None) or os.getenv("S3_MODE", "local")).strip().lower()
        self.endpoint = (getattr(settings, "S3_ENDPOINT", None) or os.getenv("S3_ENDPOINT", "storage")).strip()
        self.bucket = (getattr(settings, "S3_BUCKET", None) or os.getenv("S3_BUCKET", "")).strip()
        self.key = (getattr(settings, "S3_KEY", None) or os.getenv("S3_KEY", "")).strip()
        self.secret = (getattr(settings, "S3_SECRET", None) or os.getenv("S3_SECRET", "")).strip()
        self.region = (getattr(settings, "S3_REGION", None) or os.getenv("S3_REGION", "us-east-1")).strip()

        # Local storage directory root
        if self.mode == "local" or not self.endpoint.startswith(("http://", "https://")):
            dir_name = self.endpoint if not self.endpoint.startswith(("http://", "https://")) else "storage"
            self.local_dir = Path(__file__).resolve().parent.parent / dir_name
            self.local_dir.mkdir(parents=True, exist_ok=True)
        else:
            self.local_dir = Path(__file__).resolve().parent.parent / "storage"
            self.local_dir.mkdir(parents=True, exist_ok=True)

        self._s3_client = None

    @property
    def is_s3(self) -> bool:
        return self.mode == "s3"

    def _get_s3_client(self):
        if self._s3_client is None:
            self._s3_client = boto3.client(
                "s3",
                endpoint_url=self.endpoint,
                aws_access_key_id=self.key or None,
                aws_secret_access_key=self.secret or None,
                region_name=self.region,
                config=Config(signature_version="s3v4"),
            )
        return self._s3_client

    def extract_key(self, path_or_url: str) -> str:
        """Extracts the storage relative key (e.g. images/user/art.png) from a path or full URL."""
        if not path_or_url:
            return ""
        clean = str(path_or_url).replace("\\", "/")
        clean = clean.split("?")[0]
        for prefix in ["images/", "gcode/", "scripts/"]:
            idx = clean.find(prefix)
            if idx != -1:
                return clean[idx:]
        if self.bucket and f"/{self.bucket}/" in clean:
            return clean.split(f"/{self.bucket}/", 1)[1]
        return clean.lstrip("/")

    def get_url(self, key_or_url: str, request: Optional[Request] = None) -> str:
        """
        Dynamically returns full accessible URL to access the file.
        In S3 mode: generates a fresh 7-day SigV4 presigned URL so files are 100%
        accessible to mobile apps and browsers without 403 AccessDenied errors.
        In local mode: returns http://<host>/storage/{clean_key}.
        """
        clean_key = self.extract_key(key_or_url)
        if not clean_key:
            return ""

        if self.is_s3:
            s3 = self._get_s3_client()
            try:
                # 7-day presigned URL (604,800 seconds max allowed by SigV4)
                return s3.generate_presigned_url(
                    "get_object",
                    Params={"Bucket": self.bucket, "Key": clean_key},
                    ExpiresIn=604800,
                )
            except Exception as e:
                endpoint_url = self.endpoint.rstrip("/")
                return f"{endpoint_url}/{self.bucket}/{clean_key}"

        # Local mode
        base_url = build_base_url(request)
        folder = self.local_dir.name
        return f"{base_url}/{folder}/{clean_key}"

    def get_local_path(self, key: str, create_dir: bool = False) -> Path:
        """Returns local filesystem Path for a key. Only creates parent directories when create_dir=True."""
        clean_key = self.extract_key(key)
        path = self.local_dir / clean_key
        if create_dir:
            path.parent.mkdir(parents=True, exist_ok=True)
        return path

    def save_bytes(
        self,
        key: str,
        data: bytes,
        content_type: Optional[str] = None,
        request: Optional[Request] = None,
    ) -> str:
        """
        Saves raw bytes into the active storage backend (S3 cloud or Local filesystem).
        In S3 mode: uploads directly to S3. Never writes to local disk!
        In Local mode: writes to backend/storage/{clean_key}.
        Returns the resolved URL.
        """
        clean_key = self.extract_key(key)

        if self.is_s3:
            s3 = self._get_s3_client()
            content_type = content_type or "application/octet-stream"
            s3.put_object(
                Bucket=self.bucket,
                Key=clean_key,
                Body=data,
                ContentType=content_type,
            )
            return self.get_url(clean_key, request)

        # Local mode
        dest_path = self.get_local_path(clean_key, create_dir=True)
        dest_path.write_bytes(data)
        return self.get_url(clean_key, request)

    def save_text(
        self,
        key: str,
        text_content: str,
        content_type: str = "text/plain; charset=utf-8",
        request: Optional[Request] = None,
    ) -> str:
        """Saves text content into the active storage backend (S3 cloud or Local filesystem)."""
        return self.save_bytes(
            key=key,
            data=text_content.encode("utf-8"),
            content_type=content_type,
            request=request,
        )

    def save_file(
        self,
        key: str,
        file_path: Union[str, Path],
        content_type: Optional[str] = None,
        request: Optional[Request] = None,
        remove_src: bool = False,
    ) -> str:
        """
        Saves an existing file into the active storage backend (S3 cloud or Local filesystem).
        If remove_src=True, deletes file_path after upload (useful for temporary files).
        Returns the resolved URL.
        """
        clean_key = self.extract_key(key)
        src_path = Path(file_path)

        if not src_path.is_file():
            raise FileNotFoundError(f"Source file not found: {src_path}")

        try:
            if self.is_s3:
                s3 = self._get_s3_client()
                extra_args = {}
                if content_type:
                    extra_args["ContentType"] = content_type
                s3.upload_file(str(src_path), self.bucket, clean_key, ExtraArgs=extra_args)
                return self.get_url(clean_key, request)

            # Local mode
            dest_path = self.get_local_path(clean_key, create_dir=True)
            if src_path.resolve() != dest_path.resolve():
                shutil.copy2(str(src_path), str(dest_path))
            return self.get_url(clean_key, request)
        finally:
            if remove_src and src_path.is_file():
                try:
                    src_path.unlink()
                except Exception:
                    pass

    # Aliases for backwards compatibility
    upload_bytes = save_bytes
    upload_file = save_file

    def read_bytes(self, key_or_url: str) -> Optional[bytes]:
        """Reads raw bytes for a stored key or URL from the active storage backend."""
        clean_key = self.extract_key(key_or_url)
        if not clean_key:
            return None

        if self.is_s3:
            try:
                s3 = self._get_s3_client()
                response = s3.get_object(Bucket=self.bucket, Key=clean_key)
                return response["Body"].read()
            except ClientError as e:
                code = e.response.get("Error", {}).get("Code", "")
                if code not in ("NoSuchKey", "404", "ResourceNotFoundException"):
                    print(f"[STORAGE S3] Could not read bytes for {clean_key}: {e}")
                return None
            except Exception as e:
                err_str = str(e)
                if "NoSuchKey" not in err_str and "404" not in err_str:
                    print(f"[STORAGE S3] Could not read bytes for {clean_key}: {e}")
                return None

        # Local mode
        path = self.get_local_path(clean_key)
        if path.is_file():
            try:
                return path.read_bytes()
            except Exception as e:
                print(f"[STORAGE LOCAL] Could not read bytes for {clean_key}: {e}")
                return None
        return None

    def read_text(self, key_or_url: str) -> Optional[str]:
        """Reads text content for a stored key or URL from the active storage backend."""
        b = self.read_bytes(key_or_url)
        if b is not None:
            try:
                return b.decode("utf-8")
            except Exception:
                return b.decode("utf-8", errors="replace")
        return None

    def read_image(self, key_or_url: str) -> Optional[Image.Image]:
        """Reads an image from active storage backend directly into an in-memory PIL Image."""
        b = self.read_bytes(key_or_url)
        if b:
            try:
                img = Image.open(io.BytesIO(b))
                img.load()
                return img
            except Exception as e:
                print(f"[STORAGE] Failed to decode image for {key_or_url}: {e}")
                return None
        return None

    def find_art_original_image(self, user_id: str, art_id: str) -> Optional[str]:
        """Finds the original uploaded photo key for an art project in active storage backend."""
        user_id_str = str(user_id)
        art_id_str = str(art_id)

        if self.is_s3:
            try:
                s3 = self._get_s3_client()
                prefix = f"images/{user_id_str}/{art_id_str}."
                resp = s3.list_objects_v2(Bucket=self.bucket, Prefix=prefix, MaxKeys=5)
                for obj in resp.get("Contents", []):
                    k = obj["Key"]
                    if not k.endswith("/"):
                        return k
            except Exception as e:
                print(f"[STORAGE S3] Error listing original image for {art_id_str}: {e}")

            # Fallback to local files if S3 doesn't have it
            local_user_dir = self.local_dir / "images" / user_id_str
            if local_user_dir.exists():
                for f in local_user_dir.glob(f"{art_id_str}.*"):
                    if f.is_file() and f.parent == local_user_dir:
                        return f"images/{user_id_str}/{f.name}"
            return None

        # Local mode
        local_user_dir = self.local_dir / "images" / user_id_str
        if local_user_dir.exists():
            for f in local_user_dir.glob(f"{art_id_str}.*"):
                if f.is_file() and f.parent == local_user_dir:
                    return f"images/{user_id_str}/{f.name}"
        return None

    def file_exists(self, key_or_url: str) -> bool:
        """Checks if a file exists in the active storage backend."""
        return self.get_file_info(key_or_url) is not None

    def get_file_info(self, key_or_url: str) -> Optional[Dict[str, Any]]:
        """Returns metadata (size, content_type) for a key in the active storage backend."""
        clean_key = self.extract_key(key_or_url)
        if not clean_key:
            return None

        if self.is_s3:
            try:
                s3 = self._get_s3_client()
                head = s3.head_object(Bucket=self.bucket, Key=clean_key)
                content_type = head.get("ContentType") or "application/octet-stream"
                if clean_key.endswith(".pdf"):
                    content_type = "application/pdf"
                return {
                    "size": head.get("ContentLength", 0),
                    "content_type": content_type,
                }
            except ClientError:
                return None
            except Exception:
                return None

        # Local mode
        path = self.get_local_path(clean_key)
        if path.is_file() and path.stat().st_size > 0:
            content_type = "application/octet-stream"
            if clean_key.endswith(".pdf"):
                content_type = "application/pdf"
            elif clean_key.endswith((".png", ".jpg", ".jpeg", ".webp")):
                ext = clean_key.split(".")[-1].lower()
                content_type = f"image/{'jpeg' if ext == 'jpg' else ext}"
            return {
                "size": path.stat().st_size,
                "content_type": content_type,
            }
        return None

    def delete_file(self, key_or_url: str) -> bool:
        """
        Deletes a single file by key or URL from the active storage backend.
        Also guarantees any local temporary copy is deleted.
        """
        clean_key = self.extract_key(key_or_url)
        if not clean_key:
            return False

        deleted = False

        # 1. Delete from S3 if in S3 mode
        if self.is_s3:
            try:
                s3 = self._get_s3_client()
                s3.delete_object(Bucket=self.bucket, Key=clean_key)
                deleted = True
            except Exception as e:
                print(f"[STORAGE S3] Could not delete {clean_key}: {e}")

        # 2. Always clean from local filesystem if present
        path = self.get_local_path(clean_key, create_dir=False)
        if path.is_file():
            try:
                path.unlink()
                deleted = True
                if path.parent.exists() and not any(path.parent.iterdir()):
                    try:
                        path.parent.rmdir()
                    except Exception:
                        pass
            except Exception as e:
                print(f"[STORAGE LOCAL] Could not delete {clean_key}: {e}")

        return deleted

    def delete_art_files(self, user_id: str, art_id: str) -> Dict[str, List[str]]:
        """
        Deletes all files associated with an artwork (original photo, canvas preview, string art preview, G-code, script PDF).
        Wipes from S3 cloud AND cleans up any local disk files completely.
        """
        deleted_files: Dict[str, List[str]] = {
            "images": [],
            "canvas": [],
            "stringart": [],
            "gcode": [],
            "scripts": [],
        }

        user_id_str = str(user_id)
        art_id_str = str(art_id)

        # Build variants for art_id (e.g. "art_xxx" and "xxx") to handle both naming conventions
        clean_raw = art_id_str[4:] if art_id_str.startswith("art_") else art_id_str
        id_variants = list(dict.fromkeys([
            art_id_str,
            f"art_{clean_raw}",
            clean_raw,
        ]))

        # 1. Delete from S3 bucket if in S3 mode
        if self.is_s3:
            s3 = self._get_s3_client()
            prefixes = []
            for var_id in id_variants:
                prefixes.extend([
                    ("images", f"images/{user_id_str}/{var_id}"),
                    ("canvas", f"images/{user_id_str}/canvas/{var_id}"),
                    ("stringart", f"images/{user_id_str}/stringart/{var_id}"),
                    ("gcode", f"gcode/{user_id_str}/{var_id}"),
                    ("scripts", f"scripts/{user_id_str}/{var_id}"),
                ])
            for category, prefix in prefixes:
                try:
                    paginator = s3.get_paginator("list_objects_v2")
                    for page in paginator.paginate(Bucket=self.bucket, Prefix=prefix):
                        for obj in page.get("Contents", []):
                            k = obj["Key"]
                            s3.delete_object(Bucket=self.bucket, Key=k)
                            if k not in deleted_files[category]:
                                deleted_files[category].append(k)
                except Exception as e:
                    print(f"[STORAGE S3] Error deleting prefix {prefix}: {e}")

        # 2. Always delete matching files from local directory as well
        categories = {
            "images": self.local_dir / "images" / user_id_str,
            "canvas": self.local_dir / "images" / user_id_str / "canvas",
            "stringart": self.local_dir / "images" / user_id_str / "stringart",
            "gcode": self.local_dir / "gcode" / user_id_str,
            "scripts": self.local_dir / "scripts" / user_id_str,
        }

        for cat, folder in categories.items():
            if folder.exists():
                for var_id in id_variants:
                    for f in folder.glob(f"{var_id}.*"):
                        if f.is_file() and (cat != "images" or f.parent == folder):
                            try:
                                f.unlink()
                                if f.name not in deleted_files[cat]:
                                    deleted_files[cat].append(f.name)
                            except Exception as e:
                                print(f"[STORAGE LOCAL] Error deleting file {f}: {e}")

        # Also clean any legacy path: storage/{user_id}/{art_id}.*
        legacy_dir = self.local_dir / user_id_str
        if legacy_dir.exists():
            for var_id in id_variants:
                for f in legacy_dir.glob(f"{var_id}.*"):
                    if f.is_file():
                        try:
                            f.unlink()
                            if f.name not in deleted_files["images"]:
                                deleted_files["images"].append(f.name)
                        except Exception:
                            pass

        return deleted_files


# Global singleton instance
storage = StorageService()
