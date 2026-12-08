"""Pluggable storage providers for candidate resumes, metadata, embeddings, and FAISS indexes."""
from abc import ABC, abstractmethod
from dataclasses import dataclass
import os
from pathlib import Path
import time

from src.schemas.errors import InvalidInputError, NotFoundError
from src.utils.logger import logger


def _sanitize_name(file_name: str) -> str:
    raw = (file_name or "").strip()
    if not raw or "/" in raw or "\\" in raw or ".." in raw or Path(raw).name != raw:
        raise InvalidInputError("Invalid file name.")
    return raw


@dataclass(frozen=True)
class StoredObjectInfo:
    name: str
    size: int
    mtime: float


class StorageProvider(ABC):
    provider_name: str

    @abstractmethod
    def list_resumes(self) -> list[StoredObjectInfo]:
        ...

    @abstractmethod
    def resume_exists(self, file_name: str) -> bool:
        ...

    @abstractmethod
    def read_resume(self, file_name: str) -> bytes:
        ...

    @abstractmethod
    def write_resume(self, file_name: str, data: bytes) -> StoredObjectInfo:
        ...

    @abstractmethod
    def delete_resume(self, file_name: str) -> None:
        ...

    @abstractmethod
    def read_metadata(self) -> bytes | None:
        ...

    @abstractmethod
    def write_metadata(self, data: bytes) -> None:
        ...

    @abstractmethod
    def read_embeddings(self) -> bytes | None:
        ...

    @abstractmethod
    def write_embeddings(self, data: bytes) -> None:
        ...

    @abstractmethod
    def read_faiss_index(self) -> bytes | None:
        ...

    @abstractmethod
    def write_faiss_index(self, data: bytes) -> None:
        ...

    @abstractmethod
    def delete_faiss_index(self) -> None:
        ...

    @abstractmethod
    def health_check(self) -> bool:
        ...


class LocalStorageProvider(StorageProvider):
    provider_name = "local"

    def __init__(self, resumes_dir: Path, metadata_dir: Path, index_dir: Path):
        self.resumes_dir = Path(resumes_dir)
        self.metadata_dir = Path(metadata_dir)
        self.index_dir = Path(index_dir)

    @property
    def _meta_path(self) -> Path:
        return self.metadata_dir / "library.json"

    @property
    def _vec_path(self) -> Path:
        return self.index_dir / "embeddings.npz"

    @property
    def _faiss_path(self) -> Path:
        return self.index_dir / "faiss_index.bin"

    def _atomic_write(self, target: Path, data: bytes) -> None:
        target.parent.mkdir(parents=True, exist_ok=True)
        tmp = target.with_name(f"{target.name}.tmp")
        tmp.write_bytes(data)
        os.replace(tmp, target)

    def list_resumes(self) -> list[StoredObjectInfo]:
        self.resumes_dir.mkdir(parents=True, exist_ok=True)
        items: list[StoredObjectInfo] = []
        for path in sorted(self.resumes_dir.glob("*.pdf")):
            if path.is_file():
                stat = path.stat()
                items.append(StoredObjectInfo(name=path.name, size=stat.st_size, mtime=stat.st_mtime))
        return items

    def resume_exists(self, file_name: str) -> bool:
        name = _sanitize_name(file_name)
        return (self.resumes_dir / name).is_file()

    def read_resume(self, file_name: str) -> bytes:
        name = _sanitize_name(file_name)
        path = self.resumes_dir / name
        if not path.is_file():
            raise NotFoundError("The resume file is no longer in the candidate pool.")
        return path.read_bytes()

    def write_resume(self, file_name: str, data: bytes) -> StoredObjectInfo:
        name = _sanitize_name(file_name)
        target = self.resumes_dir / name
        self._atomic_write(target, data)
        stat = target.stat()
        return StoredObjectInfo(name=name, size=stat.st_size, mtime=stat.st_mtime)

    def delete_resume(self, file_name: str) -> None:
        name = _sanitize_name(file_name)
        (self.resumes_dir / name).unlink(missing_ok=True)

    def read_metadata(self) -> bytes | None:
        return self._meta_path.read_bytes() if self._meta_path.is_file() else None

    def write_metadata(self, data: bytes) -> None:
        self._atomic_write(self._meta_path, data)

    def read_embeddings(self) -> bytes | None:
        return self._vec_path.read_bytes() if self._vec_path.is_file() else None

    def write_embeddings(self, data: bytes) -> None:
        self._atomic_write(self._vec_path, data)

    def read_faiss_index(self) -> bytes | None:
        return self._faiss_path.read_bytes() if self._faiss_path.is_file() else None

    def write_faiss_index(self, data: bytes) -> None:
        self._atomic_write(self._faiss_path, data)

    def delete_faiss_index(self) -> None:
        self._faiss_path.unlink(missing_ok=True)

    def health_check(self) -> bool:
        try:
            for d in (self.resumes_dir, self.metadata_dir, self.index_dir):
                d.mkdir(parents=True, exist_ok=True)
            probe = self.metadata_dir / ".local_health_probe"
            probe.write_text("ok", encoding="utf-8")
            probe.unlink(missing_ok=True)
            return True
        except OSError:
            return False


class S3StorageProvider(StorageProvider):
    provider_name = "s3"

    def __init__(
        self,
        bucket: str,
        access_key_id: str,
        secret_access_key: str,
        endpoint_url: str | None = None,
        region: str = "auto",
        prefix: str = "resume-analyzer",
        force_path_style: bool = True,
        client=None,
    ):
        self.bucket = bucket
        self.prefix = prefix.strip("/")
        if client is not None:
            self._client = client
        else:
            import boto3
            from botocore.config import Config

            cfg = Config(
                s3={"addressing_style": "path" if force_path_style else "virtual"},
                retries={"max_attempts": 3, "mode": "standard"},
                connect_timeout=5,
                read_timeout=30,
            )
            kwargs = {
                "service_name": "s3",
                "aws_access_key_id": access_key_id,
                "aws_secret_access_key": secret_access_key,
                "region_name": region or "auto",
                "config": cfg,
            }
            if endpoint_url:
                kwargs["endpoint_url"] = endpoint_url.rstrip("/")
            self._client = boto3.client(**kwargs)

    def _key(self, *parts: str) -> str:
        clean = [p.strip("/") for p in parts if p and p.strip("/")]
        if self.prefix:
            return "/".join([self.prefix, *clean])
        return "/".join(clean)

    def _resume_key(self, file_name: str) -> str:
        return self._key("resumes", _sanitize_name(file_name))

    @staticmethod
    def _is_not_found(exc: Exception) -> bool:
        response = getattr(exc, "response", None) or {}
        code = str(response.get("Error", {}).get("Code", ""))
        status = response.get("ResponseMetadata", {}).get("HTTPStatusCode")
        return code in {"404", "NoSuchKey", "NotFound"} or status == 404

    def _get_object_or_none(self, key: str) -> bytes | None:
        try:
            resp = self._client.get_object(Bucket=self.bucket, Key=key)
            body = resp["Body"]
            try:
                return body.read()
            finally:
                if hasattr(body, "close"):
                    body.close()
        except Exception as exc:
            if self._is_not_found(exc):
                return None
            raise

    def list_resumes(self) -> list[StoredObjectInfo]:
        prefix = self._key("resumes") + "/"
        items: list[StoredObjectInfo] = []
        token = None
        while True:
            kwargs = {"Bucket": self.bucket, "Prefix": prefix}
            if token:
                kwargs["ContinuationToken"] = token
            resp = self._client.list_objects_v2(**kwargs)
            for obj in resp.get("Contents", []):
                key = obj["Key"]
                name = key[len(prefix):] if key.startswith(prefix) else Path(key).name
                if not name or "/" in name or not name.lower().endswith(".pdf"):
                    continue
                last_mod = obj.get("LastModified")
                mtime = last_mod.timestamp() if hasattr(last_mod, "timestamp") else time.time()
                items.append(StoredObjectInfo(name=name, size=int(obj["Size"]), mtime=float(mtime)))
            if not resp.get("IsTruncated"):
                break
            token = resp.get("NextContinuationToken")
        items.sort(key=lambda item: item.name.lower())
        return items

    def resume_exists(self, file_name: str) -> bool:
        key = self._resume_key(file_name)
        try:
            self._client.head_object(Bucket=self.bucket, Key=key)
            return True
        except Exception as exc:
            if self._is_not_found(exc):
                return False
            raise

    def read_resume(self, file_name: str) -> bytes:
        data = self._get_object_or_none(self._resume_key(file_name))
        if data is None:
            raise NotFoundError("The resume file is no longer in the candidate pool.")
        return data

    def write_resume(self, file_name: str, data: bytes) -> StoredObjectInfo:
        name = _sanitize_name(file_name)
        key = self._resume_key(name)
        self._client.put_object(Bucket=self.bucket, Key=key, Body=data, ContentType="application/pdf")
        try:
            head = self._client.head_object(Bucket=self.bucket, Key=key)
            last_mod = head.get("LastModified")
            mtime = last_mod.timestamp() if hasattr(last_mod, "timestamp") else time.time()
            size = int(head.get("ContentLength", len(data)))
        except Exception:
            mtime = time.time()
            size = len(data)
        return StoredObjectInfo(name=name, size=size, mtime=float(mtime))

    def delete_resume(self, file_name: str) -> None:
        self._client.delete_object(Bucket=self.bucket, Key=self._resume_key(file_name))

    def read_metadata(self) -> bytes | None:
        return self._get_object_or_none(self._key("metadata", "library.json"))

    def write_metadata(self, data: bytes) -> None:
        self._client.put_object(
            Bucket=self.bucket,
            Key=self._key("metadata", "library.json"),
            Body=data,
            ContentType="application/json",
        )

    def read_embeddings(self) -> bytes | None:
        return self._get_object_or_none(self._key("indexes", "embeddings.npz"))

    def write_embeddings(self, data: bytes) -> None:
        self._client.put_object(
            Bucket=self.bucket,
            Key=self._key("indexes", "embeddings.npz"),
            Body=data,
            ContentType="application/octet-stream",
        )

    def read_faiss_index(self) -> bytes | None:
        return self._get_object_or_none(self._key("indexes", "faiss_index.bin"))

    def write_faiss_index(self, data: bytes) -> None:
        self._client.put_object(
            Bucket=self.bucket,
            Key=self._key("indexes", "faiss_index.bin"),
            Body=data,
            ContentType="application/octet-stream",
        )

    def delete_faiss_index(self) -> None:
        self._client.delete_object(Bucket=self.bucket, Key=self._key("indexes", "faiss_index.bin"))

    def health_check(self) -> bool:
        try:
            self._client.head_bucket(Bucket=self.bucket)
            return True
        except Exception as exc:
            logger.warning("External S3 storage health check failed: %s", exc)
            return False


def create_storage_provider(cfg=None) -> StorageProvider:
    if cfg is None:
        from configs.settings import settings as cfg

    backend = (cfg.STORAGE_BACKEND or "local").strip().lower()
    if backend == "s3":
        key_id = cfg.S3_ACCESS_KEY_ID.get_secret_value() if cfg.S3_ACCESS_KEY_ID else ""
        secret = cfg.S3_SECRET_ACCESS_KEY.get_secret_value() if cfg.S3_SECRET_ACCESS_KEY else ""
        if not cfg.S3_BUCKET or not key_id or not secret:
            raise RuntimeError(
                "STORAGE_BACKEND='s3' requires S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY."
            )
        return S3StorageProvider(
            bucket=cfg.S3_BUCKET,
            access_key_id=key_id,
            secret_access_key=secret,
            endpoint_url=cfg.S3_ENDPOINT_URL,
            region=cfg.S3_REGION,
            prefix=cfg.S3_PREFIX,
            force_path_style=cfg.S3_FORCE_PATH_STYLE,
        )

    if backend == "local":
        return LocalStorageProvider(
            resumes_dir=cfg.RESUMES_DIR,
            metadata_dir=cfg.METADATA_DIR,
            index_dir=cfg.INDEXES_DIR,
        )

    raise RuntimeError(f"Unsupported STORAGE_BACKEND '{backend}'. Expected 'local' or 's3'.")
