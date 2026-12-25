"""Servis yapılandırması.

Tüm değerler ortam değişkenleri veya `.env` dosyasından okunur.
Karar eşikleri, veritabanındaki `system_setting.decision.thresholds` ile
aynı varsayılanlara sahiptir (bkz. infra/init.sql).
"""

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = "yaya-ai-service"
    environment: str = "development"
    log_level: str = "info"

    # ONNX ağırlıklarının bulunacağı dizin (git'e girmez)
    model_dir: str = "./models"
    detector_model_file: str = "detector.onnx"
    segmenter_model_file: str = "segmenter.onnx"
    crosswalk_model_file: str = "crosswalk.onnx"
    surface_classifier_model_file: str = "surface_classifier.onnx"

    # Model sözleşmesi
    detector_output_format: Literal["yolo", "detr"] = "yolo"
    detector_input_size: int = 640
    segmenter_input_size: int = 512
    crosswalk_input_size: int = 512

    # Yüzey bozulması yedek sınıflandırıcısı (DINOv2 tiny, kuantize ONNX).
    # Yalnızca dedektör hiç tespit bulamadığında çalışır; eşik altındaki
    # olasılıklar tespit üretmez. `surface_classifier_enabled=false` ile veya
    # model dosyası yokken kanal tamamen devre dışı kalır.
    surface_classifier_enabled: bool = True
    surface_classifier_input_size: int = 224
    surface_classifier_resize_short_edge: int = 256
    surface_classifier_crop_fraction: float = 0.7
    surface_classifier_threshold: float = 0.96
    #: Yaya geçidi dedektörü (CDSet-3434) güven eşiği. Binary testte 0.35:
    #: pozitif yakalama %87,3; negatif yanlış alarm %0,8.
    crosswalk_confidence_threshold: float = 0.35
    detector_confidence_threshold: float = 0.25
    detector_iou_threshold: float = 0.45
    max_detections: int = 50

    # Sınıf adları: boşsa `model_dir/classes.json`, o da yoksa yerleşik şema.
    model_classes: str = ""

    # Çıkarım / ön işleme sınırları
    analysis_max_dimension: int = 1024
    max_upload_mb: int = 12
    max_image_dimension: int = 4096
    onnx_intra_op_threads: int = 2

    # Skor kalibrasyonu (temperature scaling; 1.0 = kalibrasyon yok)
    score_temperature: float = 1.0

    # Skor füzyon profili:
    #   - "violation_detector": yalnızca ihlal görselleriyle eğitilmiş dedektör
    #     (tespit güveni birincil; segmenter alan farkına dayanıklı).
    #   - "placement_fusion": genel dedektör + segmenter konum füzyonu.
    scoring_profile: Literal["placement_fusion", "violation_detector"] = (
        "violation_detector"
    )

    # Ağırlıklar yoksa yalnızca açıkça seçilmiş development/test ortamlarında
    # kullanılabilen deterministik yedek hat.
    allow_heuristic_fallback: bool = False
    warmup_on_startup: bool = True

    # KVKK: yüz/plaka anonimleştirme. Gerçek model yokken sezgisel hat
    # kullanılabilir; üretimde false yapıp doğrulanmış model bağlayın.
    allow_heuristic_anonymization: bool = True

    # Karar mekanizması eşikleri
    auto_accept_threshold: float = 0.85
    manual_review_threshold: float = 0.60

    #: Otomatik kabul için gereken en düşük kaldırım örtüşmesi. Segmenter
    #: kaldırım kanıtı üretemiyorsa (ör. alan farkı) karar insana devredilir;
    #: böylece sokakta park etmiş normal araçlar otomatik onaylanmaz.
    min_overlap_for_auto_accept: float = 0.15

    #: Araç kutusu yaya geçidi maskesiyle bu orandan fazla örtüşüyorsa ihlal
    #: "yaya geçidi ihlali" olarak sınıflandırılır.
    crosswalk_promote_overlap: float = 0.15

    cors_origins: str = "http://localhost:3002,http://localhost:3001"

    @model_validator(mode="after")
    def validate_runtime_safety(self) -> "Settings":
        environment = self.environment.strip().lower()
        if environment not in {"development", "test", "production"}:
            raise ValueError(
                "ENVIRONMENT must be one of: development, test, production"
            )
        if self.allow_heuristic_fallback and environment == "production":
            raise ValueError(
                "ALLOW_HEURISTIC_FALLBACK must be false in production"
            )
        return self

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def thresholds(self) -> dict[str, float]:
        return {
            "auto_accept": self.auto_accept_threshold,
            "manual_review": self.manual_review_threshold,
        }

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024

    @property
    def detector_path(self) -> Path:
        return Path(self.model_dir) / self.detector_model_file

    @property
    def segmenter_path(self) -> Path:
        return Path(self.model_dir) / self.segmenter_model_file

    @property
    def crosswalk_path(self) -> Path:
        return Path(self.model_dir) / self.crosswalk_model_file

    @property
    def surface_classifier_path(self) -> Path:
        return Path(self.model_dir) / self.surface_classifier_model_file

    @property
    def classes_path(self) -> Path:
        return Path(self.model_dir) / "classes.json"


@lru_cache
def get_settings() -> Settings:
    """Ayarları tek seferlik yükler (FastAPI dependency olarak kullanılabilir)."""
    return Settings()
