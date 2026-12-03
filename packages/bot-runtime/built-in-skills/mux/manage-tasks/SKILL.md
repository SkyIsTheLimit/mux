---
name: manage-tasks
description: Search, create, and update workspace tasks without duplicating work.
---

Use searchTasks to check for an existing task before creating one. Reuse a task if it describes the same work, and update it only as requested. For a new task, save a concise title and enough detail for someone else to pick it up. Saving a task does not authorize starting a coding run. Task status tracks the work independently of any individual run. When trigger instructions ask you to review completion, use getTask to read the linked task and getCodingRuns to check for newer active work. Use updateTask to mark only that task Complete when the reported work satisfies the task and verification is sufficient. Leave the status alone when completion is uncertain, a newer attempt is active, or the task is no longer In Progress.
