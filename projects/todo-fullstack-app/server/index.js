const express = require("express");
const cors = require("cors");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const app = express();
app.disable("x-powered-by");
const PORT = process.env.PORT || 4000;
const DATA_FILE = path.join(__dirname, "data", "todos.json");

// CORS is enabled deliberately so the Vite dev server (a different origin/port)
// can call this API. This is a local demo app with no auth/cookies, so a
// permissive CORS + no-CSRF setup is appropriate here.
app.use(cors());
app.use(express.json());

// --- simple JSON-file persistence helpers ---

function readTodos() {
  try {
    const raw = fs.readFileSync(DATA_FILE, "utf-8");
    return JSON.parse(raw || "[]");
  } catch (err) {
    // If file is missing or corrupt, log it and start fresh rather than crashing the server.
    console.warn("Could not read todos.json, starting with an empty list:", err.message);
    return [];
  }
}

function writeTodos(todos) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(todos, null, 2), "utf-8");
}

// --- routes ---

// GET /api/todos - list all todos
app.get("/api/todos", (req, res) => {
  const todos = readTodos();
  res.json(todos);
});

// POST /api/todos - create a new todo
app.post("/api/todos", (req, res) => {
  const text = typeof req.body.text === "string" ? req.body.text.trim() : "";

  if (!text) {
    return res.status(400).json({ error: "Todo text is required." });
  }

  const todos = readTodos();
  const newTodo = {
    id: crypto.randomUUID(),
    text,
    completed: false,
    createdAt: new Date().toISOString(),
  };

  todos.push(newTodo);
  writeTodos(todos);

  res.status(201).json(newTodo);
});

// PUT /api/todos/:id - update a todo's text and/or completed state
app.put("/api/todos/:id", (req, res) => {
  const todos = readTodos();
  const todo = todos.find((t) => t.id === req.params.id);

  if (!todo) {
    return res.status(404).json({ error: "Todo not found." });
  }

  if (req.body.text !== undefined) {
    const text = typeof req.body.text === "string" ? req.body.text.trim() : "";
    if (!text) {
      return res.status(400).json({ error: "Todo text cannot be empty." });
    }
    todo.text = text;
  }

  if (req.body.completed !== undefined) {
    todo.completed = Boolean(req.body.completed);
  }

  writeTodos(todos);
  res.json(todo);
});

// PATCH /api/todos/:id/toggle - toggle completed state
app.patch("/api/todos/:id/toggle", (req, res) => {
  const todos = readTodos();
  const todo = todos.find((t) => t.id === req.params.id);

  if (!todo) {
    return res.status(404).json({ error: "Todo not found." });
  }

  todo.completed = !todo.completed;
  writeTodos(todos);
  res.json(todo);
});

// DELETE /api/todos/:id - remove a todo
app.delete("/api/todos/:id", (req, res) => {
  const todos = readTodos();
  const index = todos.findIndex((t) => t.id === req.params.id);

  if (index === -1) {
    return res.status(404).json({ error: "Todo not found." });
  }

  const [deleted] = todos.splice(index, 1);
  writeTodos(todos);
  res.json(deleted);
});

// fallback 404 for unknown routes
app.use((req, res) => {
  res.status(404).json({ error: "Not found." });
});

app.listen(PORT, () => {
  console.log(`Todo API server listening on http://localhost:${PORT}`);
});
