# Archived prototypes

`python-backend/` preserves the initial FastAPI/SQLModel/openpyxl prototype unchanged.
It has models and Excel helpers, but no ASGI entry point, routes, or tests. No active
workspace package, launch command, or frontend imports it. The working application
uses `server/` (Hono and `node:sqlite`).

These files are retained as historical reference, outside pnpm installation, lint,
formatting, type checking, and CI. Their original relative-path assumptions are
historical too; this directory is not a supported application or setup path.
Do not port fixes here unless reviving the prototype is an explicit task.
