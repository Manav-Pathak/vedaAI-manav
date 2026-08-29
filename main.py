"""Local entrypoint for the FastAPI backend.

Run with:  uv run python main.py   (or)   uv run uvicorn backend.app:app --reload
"""

import uvicorn


def main() -> None:
    uvicorn.run("backend.app:app", host="127.0.0.1", port=8000, reload=True)


if __name__ == "__main__":
    main()
