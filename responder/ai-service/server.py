import logging
import os
import shutil
import subprocess
import sys
import tempfile
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Optional

import cactus
import httpx
import laya
from fastapi import FastAPI
from pydantic import BaseModel, Field

logger = logging.getLogger("rakshak.ai")

BASE_DIR = Path(__file__).resolve().parent.parent
MODEL_DIR = BASE_DIR / "model"
LAYA_DIR = MODEL_DIR / "laya-multilingual"
MIRAGE_WEIGHTS = MODEL_DIR / "cactus-mirage" / "mirage.cact"
SCRIPTS_DIR = BASE_DIR / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

from download_models import MODEL_REGISTRY, ensure_models, is_model_present  # noqa: E402


class MediaItem(BaseModel):
    media_type: str
    public_url: str
    file_name: Optional[str] = None
    mime_type: Optional[str] = None
    duration_seconds: Optional[int] = None


class TriageRequest(BaseModel):
    case_code: str
    description: Optional[str] = ""
    quick_tags: list[str] = Field(default_factory=list)
    category: str = "human"
    sos_mode: str = "self"
    location_address: str = ""
    distance_km: float = 0.0
    eta_minutes: int = 0
    accuracy_meters: Optional[float] = None
    media: list[MediaItem] = Field(default_factory=list)


_laya_agent: Any = None
_mirage_model: Any = None


def get_models() -> tuple[Any, Any]:
    global _laya_agent, _mirage_model
    if not all(is_model_present(spec, MODEL_DIR) for spec in MODEL_REGISTRY):
        logger.info("Missing local AI model(s) under %s; downloading...", MODEL_DIR)
        ensure_models(model_dir=MODEL_DIR)
    if _laya_agent is None:
        _laya_agent = laya.Agent(str(LAYA_DIR), vegaml=False)
    if _mirage_model is None:
        _mirage_model = cactus.Mirage(str(MIRAGE_WEIGHTS))
    return _laya_agent, _mirage_model


@asynccontextmanager
async def lifespan(_app: FastAPI):
    get_models()
    logger.info("Loaded Laya (%s) and Mirage (%s)", LAYA_DIR, MIRAGE_WEIGHTS)
    yield


app = FastAPI(
    title="RAKSHAK Local AI Triage Sidecar",
    version="1.0.0",
    lifespan=lifespan,
)


def _format_mirage_output(raw: dict[str, Any]) -> str:
    scene = raw.get("scene") or {}
    objects = raw.get("objects") or []
    texts = raw.get("text") or []
    reasoning = raw.get("reasoning") or ""

    obj_names: list[str] = []
    for obj in objects:
        name = str(obj.get("name", "")).strip()
        if name and name not in obj_names and name != "text":
            obj_names.append(name)

    ocr_strings = [str(t.get("string", "")).strip() for t in texts if t.get("string")]
    parts: list[str] = []
    if scene:
        setting = scene.get("setting") or ""
        bg = scene.get("background") or ""
        if setting or bg:
            parts.append(f"Scene: {setting} ({bg})".strip())
    if obj_names:
        parts.append(f"Detected: {', '.join(obj_names[:8])}")
    if ocr_strings:
        parts.append(f"Text/Signs: {', '.join(ocr_strings[:5])}")
    if reasoning:
        parts.append(f"Visual cues: {reasoning[:200]}")
    return " | ".join(parts) if parts else "Visual frame inspected (no distinct hazard tags)."


def _extract_video_keyframe(video_path: Path, out_image_path: Path) -> bool:
    ffmpeg_bin = shutil.which("ffmpeg")
    if ffmpeg_bin:
        try:
            subprocess.run(
                [
                    ffmpeg_bin,
                    "-y",
                    "-i",
                    str(video_path),
                    "-vframes",
                    "1",
                    "-q:v",
                    "2",
                    str(out_image_path),
                ],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                check=True,
                timeout=15,
            )
            return out_image_path.exists()
        except Exception:
            pass

    try:
        import cv2  # type: ignore

        cap = cv2.VideoCapture(str(video_path))
        ok, frame = cap.read()
        cap.release()
        if ok and frame is not None:
            cv2.imwrite(str(out_image_path), frame)
            return out_image_path.exists()
    except Exception:
        pass
    return False


async def _analyze_media(media_items: list[MediaItem], mirage: Any) -> tuple[list[str], list[str]]:
    vision_notes: list[str] = []
    audio_notes: list[str] = []

    if not media_items:
        return vision_notes, audio_notes

    async with httpx.AsyncClient(timeout=15.0, follow_redirects=True) as client:
        with tempfile.TemporaryDirectory(prefix="rakshak_ai_") as tmpdir:
            tmp = Path(tmpdir)
            for idx, item in enumerate(media_items[:4]):
                mtype = item.media_type.lower()
                if mtype in ("image", "video"):
                    try:
                        resp = await client.get(item.public_url)
                        resp.raise_for_status()
                        ext = Path(item.file_name or f"media_{idx}").suffix or (
                            ".jpg" if mtype == "image" else ".mp4"
                        )
                        raw_path = tmp / f"input_{idx}{ext}"
                        raw_path.write_bytes(resp.content)

                        target_img = raw_path
                        if mtype == "video":
                            frame_path = tmp / f"frame_{idx}.jpg"
                            if _extract_video_keyframe(raw_path, frame_path):
                                target_img = frame_path
                            else:
                                vision_notes.append(
                                    f"Video attached ({item.file_name or 'clip'}); keyframe decoder unavailable."
                                )
                                continue

                        mirage_res = mirage.describe(str(target_img))
                        vision_notes.append(_format_mirage_output(mirage_res))
                    except Exception as exc:
                        logger.warning("Vision analysis skipped for %s: %s", item.public_url, exc)
                        vision_notes.append(
                            f"{mtype.capitalize()} attached ({item.file_name or 'file'})."
                        )
                elif mtype == "audio":
                    dur = f"{item.duration_seconds}s" if item.duration_seconds else "clip"
                    note = f"Voice/Audio evidence attached ({dur})"
                    try:
                        resp = await client.get(item.public_url)
                        resp.raise_for_status()
                        if item.public_url.lower().endswith(".wav") or (
                            item.mime_type and "wav" in item.mime_type.lower()
                        ):
                            wav_path = tmp / f"audio_{idx}.wav"
                            wav_path.write_bytes(resp.content)
                            tx = cactus.transcribe(str(wav_path))
                            if isinstance(tx, dict) and tx.get("text"):
                                note = f"Audio transcript: {tx['text']}"
                    except Exception as exc:
                        logger.warning("Audio note fallback for %s: %s", item.public_url, exc)
                    audio_notes.append(note)

    return vision_notes, audio_notes


@app.get("/health")
def health() -> dict[str, Any]:
    laya_ok = LAYA_DIR.exists()
    mirage_ok = MIRAGE_WEIGHTS.exists()
    return {
        "ok": laya_ok and mirage_ok,
        "models": {
            "laya": {"path": str(LAYA_DIR), "ready": laya_ok and _laya_agent is not None},
            "mirage": {"path": str(MIRAGE_WEIGHTS), "ready": mirage_ok and _mirage_model is not None},
        },
    }


@app.post("/triage")
async def triage(req: TriageRequest) -> dict[str, Any]:
    laya_agent, mirage_model = get_models()
    vision_notes, audio_notes = await _analyze_media(req.media, mirage_model)

    vision_summary = " ; ".join(vision_notes) if vision_notes else ""
    audio_summary = " ; ".join(audio_notes) if audio_notes else ""
    tags_text = ", ".join(req.quick_tags) if req.quick_tags else ""

    prompt_parts = []
    if req.description and req.description.strip():
        prompt_parts.append(req.description.strip())
    if tags_text:
        prompt_parts.append(f"Tags: {tags_text}")
    if vision_summary:
        prompt_parts.append(f"Visual scene: {vision_summary}")
    if audio_summary:
        prompt_parts.append(f"Audio: {audio_summary}")
    if not prompt_parts:
        prompt_parts.append(f"{req.category} emergency at {req.location_address or 'reported location'}")

    composite_prompt = ". ".join(prompt_parts)

    out = laya_agent.predict(
        composite_prompt,
        {
            "priority": {
                "type": "choice",
                "instructions": "Classify emergency urgency.",
                "criteria": {
                    "critical": "severe emergency, active fire, flames, explosion, unconscious, heavy bleeding, cardiac arrest, chest pain, road accident, trapped person, life threatening",
                    "medium": "moderate injury, fever, fracture, stranded animal, smoke smell, roadside help, non-life-threatening urgent assistance",
                    "low": "minor issue, small scratch, routine check, information request, false alarm, drill test, safe and stable",
                },
            },
            "category": {
                "type": "choice",
                "instructions": "Route incident to the best response division.",
                "criteria": {
                    "human": "human medical emergency, road accident, assault, trauma, ambulance needed",
                    "fire": "fire, explosion, electrical spark, smoke plume, building hazard, rescue",
                    "animal": "injured stray animal, wildlife rescue, trapped bird or pet",
                },
            },
        },
    )

    answers = out.get("answers", {})
    prio_ans = answers.get("priority", {})
    cat_ans = answers.get("category", {})

    ai_priority = prio_ans.get("choice", "medium")
    if ai_priority not in ("critical", "medium", "low"):
        ai_priority = "medium"

    ai_category = cat_ans.get("choice", req.category)
    if ai_category not in ("human", "fire", "animal"):
        ai_category = req.category if req.category in ("human", "fire", "animal") else "human"

    prio_probs = prio_ans.get("probabilities") or {}
    cat_probs = cat_ans.get("probabilities") or {}
    prio_conf = float(prio_probs.get(ai_priority) or prio_ans.get("confidence") or 0.5)
    cat_conf = float(cat_probs.get(ai_category) or cat_ans.get("confidence") or 0.5)
    combined_conf = round(max(0.0, min(1.0, (prio_conf + cat_conf) / 2.0)), 3)

    vision_display = vision_summary or "No visual media attached."
    reasoning = (
        f"AI-Suggested {ai_priority.upper()} priority ({round(prio_conf * 100)}% conf) -> "
        f"route to {ai_category.upper()} division. "
        f"Distance {req.distance_km:.1f} km (ETA {req.eta_minutes}m). "
        f"{vision_display}"
    )

    return {
        "ok": True,
        "case_code": req.case_code,
        "ai_priority": ai_priority,
        "ai_category": ai_category,
        "ai_confidence": combined_conf,
        "ai_vision_summary": vision_display,
        "ai_reasoning": reasoning[:600],
        "probabilities": {
            "priority": prio_probs,
            "category": cat_probs,
        },
    }


if __name__ == "__main__":
    import uvicorn

    port = int(os.environ.get("AI_SIDECAR_PORT", "8001"))
    uvicorn.run(app, host="127.0.0.1", port=port, reload=False)
