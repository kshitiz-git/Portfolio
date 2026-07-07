# Todo Full-Stack App

A simple full-stack Todo application built as a portfolio piece: a React
(Vite) frontend backed by a Node/Express REST API.

## Tech stack

- **Frontend:** React 19 (functional components + hooks), Vite, plain CSS.
- **Backend:** Node.js, Express, CORS.
- **Persistence:** a local JSON file (`server/data/todos.json`) read/written
  with Node's `fs` module. No external database required.

## Folder structure

```
todo-fullstack-app/
  client/           React (Vite) frontend
    src/
      App.jsx       Main UI: list, add, edit, complete, delete todos
      App.css        Styling
  server/           Express backend
    index.js         REST API (GET/POST/PUT/PATCH/DELETE /api/todos)
    data/
      todos.json     JSON-file "database"
  README.md
```

## API

| Method | Route                     | Description                          |
| ------ | ------------------------- | ------------------------------------- |
| GET    | `/api/todos`               | List all todos                        |
| POST   | `/api/todos`               | Create a todo (`{ "text": "..." }`)   |
| PUT    | `/api/todos/:id`           | Update a todo's text and/or completed |
| PATCH  | `/api/todos/:id/toggle`    | Toggle a todo's completed state       |
| DELETE | `/api/todos/:id`           | Delete a todo                         |

Validation: empty/whitespace-only todo text is rejected with `400`. Unknown
todo ids return `404`.

## Running locally

You need two terminals — one for the server, one for the client.

### 1. Start the backend

```bash
cd server
npm install
npm start
```

The API runs at `http://localhost:4000` by default. You can override the
port with the `PORT` environment variable, e.g. `PORT=5000 npm start` (if you
change it, also update `API_BASE` in `client/src/App.jsx` to match).

### 2. Start the frontend

```bash
cd client
npm install
npm run dev
```

The app runs at `http://localhost:5173` (Vite's default dev port) and calls
the API at `http://localhost:4000`.

Open `http://localhost:5173` in your browser to use the app.

## Notes

- This is a demo project. Data is persisted to a local JSON file
  (`server/data/todos.json`) — it is **not** meant for production use or
  concurrent/multi-user scenarios.
- CORS is enabled on the server so the Vite dev server (a different
  origin/port) can call the API during local development.
