import json
import os
from datetime import datetime
from typing import Annotated, Optional, TypedDict
from uuid import uuid4

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from langchain_core.messages import HumanMessage, SystemMessage, ToolMessage
from langchain_core.runnables import RunnableConfig
from langchain_core.tools import tool
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_tavily import TavilySearch
from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph import END, StateGraph, add_messages
from pydantic import BaseModel

load_dotenv()

llm = ChatGoogleGenerativeAI(model="gemini-3.8-flash")  # needs GOOGLE_API_KEY
search_tool = TavilySearch(max_results=3)


@tool
def get_current_time() -> str:
    """Get the current local date and time."""
    return datetime.now().strftime("%A, %d %B %Y, %I:%M %p")


tools = [search_tool, get_current_time]
tools_by_name = {t.name: t for t in tools}
llm_with_tools = llm.bind_tools(tools)

SYSTEM_PROMPT = SystemMessage(content=(
    "You are a helpful assistant. Reply in English. "
    "Use the search tool for recent news or facts you don't know."
))


class State(TypedDict):
    messages: Annotated[list, add_messages]


async def call_model(state: State, config: RunnableConfig):
    result = await llm_with_tools.ainvoke([SYSTEM_PROMPT] + state["messages"], config=config)
    return {"messages": [result]}


def tools_router(state: State):
    return "tool_node" if getattr(state["messages"][-1], "tool_calls", None) else END


async def tool_node(state: State, config: RunnableConfig):
    tool_messages = []
    for call in state["messages"][-1].tool_calls:
        selected = tools_by_name.get(call["name"])
        if selected is None:
            content = f"Unknown tool: {call['name']}"
        else:
            try:
                args = call["args"]
                if call["name"] == search_tool.name:
                    args = {"query": args.get("query", "")}
                result = await selected.ainvoke(args, config=config)
                content = result if isinstance(result, str) else json.dumps(result)
            except Exception as e:
                content = f"Tool failed: {e}"
        # every tool call needs a reply
        tool_messages.append(
            ToolMessage(content=content, tool_call_id=call["id"], name=call["name"])
        )
    return {"messages": tool_messages}


builder = StateGraph(State)
builder.add_node("model", call_model)
builder.add_node("tool_node", tool_node)
builder.set_entry_point("model")
builder.add_conditional_edges("model", tools_router)
builder.add_edge("tool_node", "model")
graph = builder.compile(checkpointer=MemorySaver())

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", os.getenv("FRONTEND_URL", "").rstrip("/")],
    allow_methods=["*"],
    allow_headers=["*"],
)


def sse(data: dict) -> str:
    # json.dumps handles all quotes and newlines safely
    return f"data: {json.dumps(data)}\n\n"


async def generate_chat_response(message: str, checkpoint_id: Optional[str] = None):
    if checkpoint_id is None:
        checkpoint_id = str(uuid4())
        yield sse({"type": "checkpoint", "checkpoint_id": checkpoint_id})

    config = {"configurable": {"thread_id": checkpoint_id}}

    try:
        async for event in graph.astream_events(
            {"messages": [HumanMessage(content=message)]}, config=config, version="v2"
        ):
            kind = event["event"]

            if kind == "on_chat_model_stream":
                text = str(event["data"]["chunk"].text)
                if text:
                    yield sse({"type": "content", "content": text})

            elif kind == "on_chat_model_end":
                for call in getattr(event["data"]["output"], "tool_calls", []):
                    if call["name"] == search_tool.name:
                        yield sse({"type": "search_start", "query": call["args"].get("query", "")})

            elif kind == "on_tool_end" and event["name"] == search_tool.name:
                output = event["data"]["output"]
                results = output.get("results", []) if isinstance(output, dict) else []
                yield sse({"type": "search_results", "urls": [r["url"] for r in results if "url" in r]})
    except Exception as e:
        print("Chat error:", repr(e))
        yield sse({"type": "error", "message": "Something went wrong. Check the server logs."})

    yield sse({"type": "end"})


@app.get("/chat_stream/{message:path}")
async def chat_stream_get(message: str, checkpoint_id: Optional[str] = None):
    return StreamingResponse(
        generate_chat_response(message, checkpoint_id),
        media_type="text/event-stream",
    )


class ChatBody(BaseModel):
    message: str
    checkpoint_id: Optional[str] = None


@app.post("/chat_stream")
async def chat_stream_post(body: ChatBody):
    return StreamingResponse(
        generate_chat_response(body.message, body.checkpoint_id),
        media_type="text/event-stream",
    )