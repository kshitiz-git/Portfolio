import { useEffect, useState } from "react";
import "./App.css";

const API_BASE = "http://localhost:4000/api/todos";

function App() {
  const [todos, setTodos] = useState([]);
  const [newText, setNewText] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editingText, setEditingText] = useState("");

  useEffect(() => {
    fetchTodos();
  }, []);

  async function fetchTodos() {
    try {
      setLoading(true);
      const res = await fetch(API_BASE);
      if (!res.ok) throw new Error("Failed to load todos");
      const data = await res.json();
      setTodos(data);
      setError("");
    } catch (err) {
      setError("Could not load todos. Is the server running?");
    } finally {
      setLoading(false);
    }
  }

  async function handleAdd(e) {
    e.preventDefault();
    const text = newText.trim();
    if (!text) return;

    try {
      const res = await fetch(API_BASE, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      if (!res.ok) throw new Error("Failed to add todo");
      const created = await res.json();
      setTodos((prev) => [...prev, created]);
      setNewText("");
      setError("");
    } catch (err) {
      setError("Could not add todo. Please try again.");
    }
  }

  async function handleToggle(todo) {
    try {
      const res = await fetch(`${API_BASE}/${todo.id}/toggle`, { method: "PATCH" });
      if (!res.ok) throw new Error("Failed to toggle todo");
      const updated = await res.json();
      setTodos((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    } catch (err) {
      setError("Could not update todo. Please try again.");
    }
  }

  async function handleDelete(id) {
    try {
      const res = await fetch(`${API_BASE}/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Failed to delete todo");
      setTodos((prev) => prev.filter((t) => t.id !== id));
    } catch (err) {
      setError("Could not delete todo. Please try again.");
    }
  }

  function startEditing(todo) {
    setEditingId(todo.id);
    setEditingText(todo.text);
  }

  function cancelEditing() {
    setEditingId(null);
    setEditingText("");
  }

  async function handleEditSave(id) {
    const text = editingText.trim();
    if (!text) return;

    try {
      const res = await fetch(`${API_BASE}/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      if (!res.ok) throw new Error("Failed to update todo");
      const updated = await res.json();
      setTodos((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      cancelEditing();
    } catch (err) {
      setError("Could not save changes. Please try again.");
    }
  }

  const remaining = todos.filter((t) => !t.completed).length;

  return (
    <div className="page">
      <div className="card">
        <h1>Todo List</h1>

        <form className="add-form" onSubmit={handleAdd}>
          <input
            type="text"
            placeholder="What needs to be done?"
            value={newText}
            onChange={(e) => setNewText(e.target.value)}
          />
          <button type="submit">Add</button>
        </form>

        {error && <p className="error-banner">{error}</p>}

        {loading ? (
          <p className="status-text">Loading todos...</p>
        ) : todos.length === 0 ? (
          <p className="empty-state">Nothing here yet. Add your first todo above.</p>
        ) : (
          <>
            <ul className="todo-list">
              {todos.map((todo) => (
                <li key={todo.id} className={`todo-item ${todo.completed ? "completed" : ""}`}>
                  <label className="todo-checkbox">
                    <input
                      type="checkbox"
                      checked={todo.completed}
                      onChange={() => handleToggle(todo)}
                    />
                  </label>

                  {editingId === todo.id ? (
                    <input
                      type="text"
                      className="edit-input"
                      value={editingText}
                      autoFocus
                      onChange={(e) => setEditingText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleEditSave(todo.id);
                        if (e.key === "Escape") cancelEditing();
                      }}
                    />
                  ) : (
                    <span className="todo-text" onDoubleClick={() => startEditing(todo)}>
                      {todo.text}
                    </span>
                  )}

                  <div className="todo-actions">
                    {editingId === todo.id ? (
                      <>
                        <button className="save-btn" onClick={() => handleEditSave(todo.id)}>
                          Save
                        </button>
                        <button className="cancel-btn" onClick={cancelEditing}>
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <button className="edit-btn" onClick={() => startEditing(todo)}>
                          Edit
                        </button>
                        <button className="delete-btn" onClick={() => handleDelete(todo.id)}>
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            <p className="footer-text">
              {remaining} {remaining === 1 ? "task" : "tasks"} remaining
            </p>
          </>
        )}
      </div>
    </div>
  );
}

export default App;
