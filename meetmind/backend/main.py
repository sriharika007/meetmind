import asyncio
import json
import os
import re
import uuid
from datetime import datetime, timezone
from typing import Any, Literal, Optional

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from groq import AsyncGroq
from hindsight_client import Hindsight
from pydantic import BaseModel, Field, field_validator

load_dotenv()

DEFAULT_HINDSIGHT_BASE_URL = "https://api.hindsight.vectorize.io"
DEFAULT_BANK_ID = "meetmind-workspace"
DEFAULT_GROQ_MODEL = "llama-3.3-70b-versatile"


def get_hindsight_config() -> tuple[str, str, str]:
    api_key = os.getenv("HINDSIGHT_API_KEY", "").strip()
    base_url = os.getenv("HINDSIGHT_BASE_URL", DEFAULT_HINDSIGHT_BASE_URL).strip() or DEFAULT_HINDSIGHT_BASE_URL
    bank_id = os.getenv("HINDSIGHT_BANK_ID", DEFAULT_BANK_ID).strip() or DEFAULT_BANK_ID
    return base_url, api_key, bank_id


def get_groq_config() -> tuple[str, str]:
    api_key = os.getenv("GROQ_API_KEY", "").strip()
    model = os.getenv("GROQ_MODEL", DEFAULT_GROQ_MODEL).strip() or DEFAULT_GROQ_MODEL
    return api_key, model


def create_hindsight_client() -> tuple[Hindsight, str]:
    base_url, api_key, bank_id = get_hindsight_config()
    if not api_key:
        raise HTTPException(
            status_code=503,
            detail={
                "error_code": "MISSING_HINDSIGHT_API_KEY",
                "message": "HINDSIGHT_API_KEY is not configured in backend environment variables.",
            },
        )
    client = Hindsight(base_url=base_url, api_key=api_key, timeout=60.0)
    return client, bank_id


def create_groq_client() -> tuple[AsyncGroq, str]:
    api_key, model = get_groq_config()
    if not api_key:
        raise HTTPException(
            status_code=503,
            detail={
                "error_code": "MISSING_GROQ_API_KEY",
                "message": "GROQ_API_KEY is not configured in backend environment variables.",
            },
        )
    return AsyncGroq(api_key=api_key), model


def slugify_tag(value: str) -> str:
    cleaned = re.sub(r"[^a-z0-9]+", "-", value.strip().lower()).strip("-")
    return cleaned[:48] if cleaned else "general"


class CommitmentInput(BaseModel):
    owner: str = Field(..., min_length=1, max_length=120)
    task: str = Field(..., min_length=1, max_length=500)
    due_date: Optional[str] = Field(default=None, max_length=64)
    status: Literal["pending", "completed"] = "pending"


class CreateMeetingRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    meeting_date: Optional[str] = Field(default=None, max_length=64)
    topic: Optional[str] = Field(default=None, max_length=160)
    attendees: list[str] = Field(..., min_length=1, max_length=50)
    notes: str = Field(..., min_length=1, max_length=20000)
    decisions: list[str] = Field(default_factory=list, max_length=50)
    commitments: list[CommitmentInput] = Field(default_factory=list, max_length=50)
    bank_id: Optional[str] = Field(default=None, max_length=120)

    @field_validator("attendees")
    @classmethod
    def clean_attendees(cls, items: list[str]) -> list[str]:
        cleaned = [item.strip() for item in items if item and item.strip()]
        if not cleaned:
            raise ValueError("At least one attendee is required.")
        return cleaned

    @field_validator("decisions")
    @classmethod
    def clean_decisions(cls, items: list[str]) -> list[str]:
        return [item.strip() for item in items if item and item.strip()]


class RecallRequest(BaseModel):
    query: str = Field(default="", max_length=1000)
    attendee: Optional[str] = Field(default=None, max_length=160)
    topic: Optional[str] = Field(default=None, max_length=160)
    max_tokens: int = Field(default=4096, ge=256, le=16384)
    budget: Literal["low", "mid", "high"] = "mid"
    bank_id: Optional[str] = Field(default=None, max_length=120)


class GenerateBriefRequest(BaseModel):
    meeting_title: str = Field(..., min_length=2, max_length=200)
    attendees: list[str] = Field(default_factory=list, max_length=30)
    topic: str = Field(..., min_length=2, max_length=300)
    agenda: Optional[str] = Field(default=None, max_length=4000)
    context: Optional[str] = Field(default=None, max_length=4000)
    budget: Literal["low", "mid", "high"] = "mid"
    bank_id: Optional[str] = Field(default=None, max_length=120)

    @field_validator("attendees")
    @classmethod
    def clean_brief_attendees(cls, items: list[str]) -> list[str]:
        return [item.strip() for item in items if item and item.strip()]


class AssistantMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(..., min_length=1, max_length=8000)


class AssistantRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=4000)
    history: list[AssistantMessage] = Field(default_factory=list, max_length=20)
    budget: Literal["low", "mid", "high"] = "mid"
    bank_id: Optional[str] = Field(default=None, max_length=120)


app = FastAPI(
    title="MeetMind AI API",
    description="FastAPI backend integrating Hindsight Cloud long-term memory and Groq AI synthesis.",
    version="1.0.0",
)

allowed_origins = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]
if os.getenv("APP_URL"):
    allowed_origins.append(os.getenv("APP_URL", "").strip())

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)


def serialize_recall_result(item: Any) -> dict[str, Any]:
    raw_entities = getattr(item, "entities", None) or []
    entities: list[str] = []
    for ent in raw_entities:
        if isinstance(ent, str):
            entities.append(ent)
        elif hasattr(ent, "name") and getattr(ent, "name"):
            entities.append(str(getattr(ent, "name")))
        elif hasattr(ent, "text") and getattr(ent, "text"):
            entities.append(str(getattr(ent, "text")))
        elif isinstance(ent, dict):
            val = ent.get("name") or ent.get("text") or ent.get("canonical_name")
            if val:
                entities.append(str(val))

    return {
        "id": str(getattr(item, "id", "")),
        "text": str(getattr(item, "text", "")),
        "type": getattr(item, "type", None),
        "context": getattr(item, "context", None),
        "occurred_start": str(getattr(item, "occurred_start", "")) if getattr(item, "occurred_start", None) else None,
        "mentioned_at": str(getattr(item, "mentioned_at", "")) if getattr(item, "mentioned_at", None) else None,
        "document_id": getattr(item, "document_id", None),
        "entities": entities,
        "metadata": getattr(item, "metadata", None) or {},
        "tags": getattr(item, "tags", None) or [],
        "scores": getattr(item, "scores", None),
    }


def format_meeting_content(payload: CreateMeetingRequest, meeting_dt: str) -> str:
    lines = [
        f"Meeting Title: {payload.title}",
        f"Date: {meeting_dt}",
        f"Topic: {payload.topic or 'General'}",
        f"Attendees: {', '.join(payload.attendees)}",
        "",
        "Meeting Notes:",
        payload.notes.strip(),
    ]

    if payload.decisions:
        lines.append("")
        lines.append("Decisions Made:")
        for idx, decision in enumerate(payload.decisions, start=1):
            lines.append(f"{idx}. {decision}")

    if payload.commitments:
        lines.append("")
        lines.append("Commitments and Action Items:")
        for idx, item in enumerate(payload.commitments, start=1):
            due_part = f" (Due: {item.due_date})" if item.due_date else ""
            lines.append(f"{idx}. [{item.status.upper()}] {item.owner}: {item.task}{due_part}")

    return "\n".join(lines)


def format_hindsight_error(exc: Exception, action: str) -> str:
    raw = str(exc)
    lower = raw.lower()
    if "scoped to the inference api" in lower:
        return (
            "Your configured HINDSIGHT_API_KEY is scoped to the inference API and cannot "
            "access Hindsight Cloud memory endpoints. Replace it with a Hindsight Cloud "
            "API key in your server environment secrets."
        )
    if "(401)" in lower or "unauthorized" in lower:
        return (
            "Hindsight Cloud rejected HINDSIGHT_API_KEY (401 Unauthorized). "
            "Verify that your Hindsight Cloud API key is valid and active."
        )
    if "(403)" in lower or "forbidden" in lower:
        return (
            "Hindsight Cloud denied access (403 Forbidden). Confirm your API key has "
            "permission to access the configured memory bank."
        )
    detail_match = re.search(r'"detail"\s*:\s*"([^"]+)"', raw)
    if detail_match:
        return f"Failed to {action} in Hindsight Cloud: {detail_match.group(1)}"
    return f"Failed to {action} in Hindsight Cloud: {raw.splitlines()[0][:240]}"


async def ensure_bank_exists(client: Hindsight, bank_id: str) -> None:
    try:
        await client.acreate_bank(
            bank_id=bank_id,
            name="MeetMind AI Workspace",
            mission=(
                "Store and recall structured meeting notes, attendees, key decisions, "
                "owner commitments, and pending tasks for executive meeting preparation."
            ),
        )
    except Exception:
        # Bank may already exist or cloud workspace auto-provisions banks on retain
        pass


@app.get("/api/health")
async def health_check() -> dict[str, Any]:
    base_url, hindsight_key, bank_id = get_hindsight_config()
    groq_key, groq_model = get_groq_config()
    return {
        "status": "ok",
        "service": "meetmind-fastapi",
        "hindsight_configured": bool(hindsight_key),
        "groq_configured": bool(groq_key),
        "hindsight_base_url": base_url,
        "bank_id": bank_id,
        "groq_model": groq_model,
    }


@app.post("/api/meetings")
async def create_meeting_memory(payload: CreateMeetingRequest) -> dict[str, Any]:
    client, default_bank_id = create_hindsight_client()
    bank_id = (payload.bank_id or default_bank_id).strip() or default_bank_id

    meeting_dt = payload.meeting_date.strip() if payload.meeting_date else datetime.now(timezone.utc).isoformat()
    document_id = f"meeting-{uuid.uuid4().hex[:12]}"
    formatted_content = format_meeting_content(payload, meeting_dt)

    tags = ["meeting"]
    if payload.topic:
        tags.append(f"topic:{slugify_tag(payload.topic)}")
    for attendee in payload.attendees:
        tags.append(f"attendee:{slugify_tag(attendee)}")

    entities = [{"text": attendee, "type": "person"} for attendee in payload.attendees]
    if payload.topic:
        entities.append({"text": payload.topic.strip(), "type": "topic"})

    metadata: dict[str, str] = {
        "title": payload.title,
        "meeting_date": meeting_dt,
        "topic": payload.topic or "General",
        "attendees": ", ".join(payload.attendees),
        "decisions_count": str(len(payload.decisions)),
        "commitments_count": str(len(payload.commitments)),
        "document_id": document_id,
    }

    try:
        await ensure_bank_exists(client, bank_id)
        retain_res = await client.aretain(
            bank_id=bank_id,
            content=formatted_content,
            timestamp=meeting_dt,
            context=f"Meeting: {payload.title} | Topic: {payload.topic or 'General'} | Attendees: {', '.join(payload.attendees)}",
            document_id=document_id,
            metadata=metadata,
            entities=entities,
            tags=tags,
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail={
                "error_code": "HINDSIGHT_RETAIN_ERROR",
                "message": format_hindsight_error(exc, "retain meeting memory"),
            },
        ) from exc
    finally:
        await client.aclose()

    return {
        "success": bool(getattr(retain_res, "success", True)),
        "bank_id": getattr(retain_res, "bank_id", bank_id) or bank_id,
        "items_count": getattr(retain_res, "items_count", 1),
        "operation_id": getattr(retain_res, "operation_id", None),
        "document_id": document_id,
        "title": payload.title,
        "meeting_date": meeting_dt,
        "message": "Meeting retained in Hindsight Cloud long-term memory.",
    }


@app.get("/api/memories")
async def list_recent_memories(
    q: Optional[str] = Query(default=None, max_length=300),
    limit: int = Query(default=25, ge=1, le=100),
    bank_id: Optional[str] = Query(default=None, max_length=120),
) -> dict[str, Any]:
    client, default_bank_id = create_hindsight_client()
    active_bank_id = (bank_id or default_bank_id).strip() or default_bank_id

    try:
        res = await client.alist_memories(
            bank_id=active_bank_id,
            search_query=q.strip() if q and q.strip() else None,
            limit=limit,
        )
        items = [serialize_recall_result(item) for item in (getattr(res, "items", None) or [])]
        total = getattr(res, "total", len(items))
        return {
            "bank_id": active_bank_id,
            "total": total,
            "items": items,
        }
    except Exception as exc:
        err_text = str(exc).lower()
        if "404" in err_text or "not found" in err_text:
            return {"bank_id": active_bank_id, "total": 0, "items": []}
        raise HTTPException(
            status_code=502,
            detail={
                "error_code": "HINDSIGHT_LIST_ERROR",
                "message": format_hindsight_error(exc, "fetch memories"),
            },
        ) from exc
    finally:
        await client.aclose()


@app.post("/api/recall")
async def recall_memories(payload: RecallRequest) -> dict[str, Any]:
    client, default_bank_id = create_hindsight_client()
    bank_id = (payload.bank_id or default_bank_id).strip() or default_bank_id

    parts: list[str] = []
    if payload.query.strip():
        parts.append(payload.query.strip())
    if payload.attendee and payload.attendee.strip():
        parts.append(f"meetings, decisions, and commitments involving {payload.attendee.strip()}")
    if payload.topic and payload.topic.strip():
        parts.append(f"topic: {payload.topic.strip()}")

    effective_query = " | ".join(parts)
    if not effective_query:
        raise HTTPException(
            status_code=400,
            detail={
                "error_code": "EMPTY_RECALL_QUERY",
                "message": "Provide a search query, attendee name, or topic to recall.",
            },
        )

    try:
        recall_res = await client.arecall(
            bank_id=bank_id,
            query=effective_query,
            max_tokens=payload.max_tokens,
            budget=payload.budget,
            include_entities=True,
        )
        memories = [serialize_recall_result(item) for item in (getattr(recall_res, "results", None) or [])]
        return {
            "bank_id": bank_id,
            "query": effective_query,
            "count": len(memories),
            "memories": memories,
        }
    except HTTPException:
        raise
    except Exception as exc:
        err_text = str(exc).lower()
        if "404" in err_text or "not found" in err_text:
            return {
                "bank_id": bank_id,
                "query": effective_query,
                "count": 0,
                "memories": [],
            }
        raise HTTPException(
            status_code=502,
            detail={
                "error_code": "HINDSIGHT_RECALL_ERROR",
                "message": format_hindsight_error(exc, "recall memories"),
            },
        ) from exc
    finally:
        await client.aclose()


@app.post("/api/brief")
async def generate_meeting_brief(payload: GenerateBriefRequest) -> dict[str, Any]:
    hindsight_client, default_bank_id = create_hindsight_client()
    groq_client, groq_model = create_groq_client()
    bank_id = (payload.bank_id or default_bank_id).strip() or default_bank_id

    queries: list[str] = [
        f"Previous meetings, decisions, commitments, and pending tasks about {payload.topic} "
        f"for meeting '{payload.meeting_title}'"
        + (f" with attendees {', '.join(payload.attendees)}" if payload.attendees else "")
    ]
    for attendee in payload.attendees[:5]:
        queries.append(f"Past decisions, open commitments, tasks, and notes involving {attendee}")

    recalled_map: dict[str, dict[str, Any]] = {}
    try:
        recall_tasks = [
            hindsight_client.arecall(
                bank_id=bank_id,
                query=q,
                max_tokens=4096,
                budget=payload.budget,
                include_entities=True,
            )
            for q in queries
        ]
        responses = await asyncio.gather(*recall_tasks, return_exceptions=True)
        for res in responses:
            if isinstance(res, Exception):
                err_str = str(res).lower()
                if "404" in err_str or "not found" in err_str:
                    continue
                raise res
            for item in getattr(res, "results", None) or []:
                serialized = serialize_recall_result(item)
                mem_id = serialized["id"] or serialized["text"][:80]
                if mem_id not in recalled_map:
                    recalled_map[mem_id] = serialized
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail={
                "error_code": "HINDSIGHT_RECALL_ERROR",
                "message": format_hindsight_error(exc, "recall context"),
            },
        ) from exc
    finally:
        await hindsight_client.aclose()

    recalled_memories = list(recalled_map.values())

    if recalled_memories:
        memory_context_blocks = []
        for idx, mem in enumerate(recalled_memories[:24], start=1):
            meta_date = mem.get("occurred_start") or mem.get("mentioned_at") or mem.get("metadata", {}).get("meeting_date") or "Unknown date"
            ctx = mem.get("context") or ""
            entities_str = ", ".join(mem.get("entities") or [])
            memory_context_blocks.append(
                f"[Memory #{idx}] Date: {meta_date} | Context: {ctx} | Entities: {entities_str}\n{mem.get('text', '')}"
            )
        memory_context = "\n\n---\n\n".join(memory_context_blocks)
    else:
        memory_context = "No prior memories were found in Hindsight Cloud for this topic or these attendees."

    system_prompt = (
        "You are MeetMind AI, an executive meeting preparation agent. "
        "Synthesize a clear, accurate, actionable meeting preparation brief grounded ONLY in the recalled Hindsight Cloud memories below. "
        "Do not invent past decisions or commitments that do not appear in the recalled memories. "
        "If no relevant prior memories exist, explicitly note that this appears to be a fresh topic/relationship and provide helpful discovery questions based on the upcoming agenda.\n\n"
        "Respond strictly with valid JSON matching this exact schema:\n"
        "{\n"
        '  "executive_summary": "2-4 sentence summary of prior history and what matters most for this meeting.",\n'
        '  "attendee_insights": [{"attendee": "Name", "context": "Key history, preferences, or stakes from past meetings"}],\n'
        '  "previous_decisions": [{"decision": "What was decided", "date": "Date or meeting context", "source_context": "Brief provenance"}],\n'
        '  "pending_tasks": [{"task": "Action item or commitment", "owner": "Person responsible", "status": "pending|at_risk|completed", "due_or_context": "Due date or meeting reference"}],\n'
        '  "suggested_questions": [{"question": "Sharp, high-leverage question to ask", "rationale": "Why this question matters now"}],\n'
        '  "talking_points": ["Concise agenda bullet 1", "Concise agenda bullet 2"]\n'
        "}"
    )

    user_prompt = (
        f"Upcoming Meeting Title: {payload.meeting_title}\n"
        f"Topic: {payload.topic}\n"
        f"Attendees: {', '.join(payload.attendees) if payload.attendees else 'Not specified'}\n"
        f"Agenda / Objectives: {payload.agenda or 'Not specified'}\n"
        f"Additional Context: {payload.context or 'None provided'}\n\n"
        f"Recalled Long-Term Memories from Hindsight Cloud ({len(recalled_memories)} items):\n"
        f"{memory_context}"
    )

    try:
        completion = await groq_client.chat.completions.create(
            model=groq_model,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            temperature=0.2,
            max_tokens=2048,
            response_format={"type": "json_object"},
        )
        raw_content = completion.choices[0].message.content or "{}"
        parsed = json.loads(raw_content)
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail={
                "error_code": "GROQ_GENERATION_ERROR",
                "message": f"Failed to generate preparation brief via Groq API: {exc}",
            },
        ) from exc

    return {
        "meeting_title": payload.meeting_title,
        "topic": payload.topic,
        "attendees": payload.attendees,
        "model_used": groq_model,
        "bank_id": bank_id,
        "memories_recalled_count": len(recalled_memories),
        "brief": {
            "executive_summary": parsed.get("executive_summary", ""),
            "attendee_insights": parsed.get("attendee_insights", []),
            "previous_decisions": parsed.get("previous_decisions", []),
            "pending_tasks": parsed.get("pending_tasks", []),
            "suggested_questions": parsed.get("suggested_questions", []),
            "talking_points": parsed.get("talking_points", []),
        },
        "recalled_memories": recalled_memories,
    }


@app.post("/api/assistant")
async def ask_memory_assistant(payload: AssistantRequest) -> dict[str, Any]:
    hindsight_client, default_bank_id = create_hindsight_client()
    groq_client, groq_model = create_groq_client()
    bank_id = (payload.bank_id or default_bank_id).strip() or default_bank_id

    recalled_memories: list[dict[str, Any]] = []
    try:
        recall_res = await hindsight_client.arecall(
            bank_id=bank_id,
            query=payload.message.strip(),
            max_tokens=4096,
            budget=payload.budget,
            include_entities=True,
        )
        recalled_memories = [
            serialize_recall_result(item)
            for item in (getattr(recall_res, "results", None) or [])
        ]
    except Exception as exc:
        err_str = str(exc).lower()
        if "404" not in err_str and "not found" not in err_str:
            raise HTTPException(
                status_code=502,
                detail={
                    "error_code": "HINDSIGHT_RECALL_ERROR",
                    "message": format_hindsight_error(exc, "recall memories"),
                },
            ) from exc
    finally:
        await hindsight_client.aclose()

    if recalled_memories:
        blocks = []
        for idx, mem in enumerate(recalled_memories[:20], start=1):
            meta_date = (
                mem.get("occurred_start")
                or mem.get("mentioned_at")
                or mem.get("metadata", {}).get("meeting_date")
                or "Unknown date"
            )
            ctx = mem.get("context") or ""
            entities_str = ", ".join(mem.get("entities") or [])
            blocks.append(
                f"[Memory #{idx}] Date: {meta_date} | Context: {ctx} | Entities: {entities_str}\n{mem.get('text', '')}"
            )
        memory_context = "\n\n---\n\n".join(blocks)
    else:
        memory_context = "No matching memories were retrieved from Hindsight Cloud for this question."

    system_prompt = (
        "You are MeetMind AI Assistant, an executive meeting memory analyst. "
        "Answer the user's question accurately and concisely using ONLY the recalled Hindsight Cloud memories provided below. "
        "Cite dates, attendees, decisions, and commitments when present. "
        "If the recalled memories do not contain the answer, state that clearly instead of guessing or fabricating details.\n\n"
        f"Recalled Long-Term Memories ({len(recalled_memories)} items):\n{memory_context}"
    )

    messages: list[dict[str, str]] = [{"role": "system", "content": system_prompt}]
    for turn in payload.history[-10:]:
        messages.append({"role": turn.role, "content": turn.content})
    messages.append({"role": "user", "content": payload.message.strip()})

    try:
        completion = await groq_client.chat.completions.create(
            model=groq_model,
            messages=messages,  # type: ignore[arg-type]
            temperature=0.2,
            max_tokens=1536,
        )
        answer = completion.choices[0].message.content or ""
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail={
                "error_code": "GROQ_GENERATION_ERROR",
                "message": f"Failed to generate assistant response via Groq API: {exc}",
            },
        ) from exc

    return {
        "answer": answer,
        "bank_id": bank_id,
        "model_used": groq_model,
        "memories_recalled_count": len(recalled_memories),
        "recalled_memories": recalled_memories,
    }

