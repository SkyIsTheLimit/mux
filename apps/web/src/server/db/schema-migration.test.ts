import assert from 'node:assert/strict'
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { deliverPendingRuns } from '../dispatch-run.server.ts'
import { assignedRun, readRuns, syncRun } from './coding-runs.server.ts'
import { connectDatabase } from './local.server.ts'

test('Hub upgrade preserves run history, artifact links, and message attachments', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'mux-schema-'))
  const filename = join(directory, 'hub.sqlite')
  const previous = join(directory, 'migrations')
  const journalPath = join(previous, 'meta/_journal.json')
  try {
    await cp('migrations', previous, { recursive: true })
    const originalJournal = await readFile(journalPath, 'utf8')
    const journal = JSON.parse(originalJournal)
    journal.entries = journal.entries.filter(
      ({ tag }: { tag: string }) => tag < '0005',
    )
    await writeFile(journalPath, JSON.stringify(journal))
    const db = await connectDatabase(filename, previous)
    db.close()

    const legacy = new DatabaseSync(filename, {
      enableForeignKeyConstraints: true,
    })
    try {
      legacy.exec(`
        INSERT INTO workspaces (id, name, description) VALUES ('w', 'Workspace', ''), ('other', 'Other', '');
        INSERT INTO actors VALUES ('bot', 'bot', 'Mux'), ('human', 'human', 'Owner');
        INSERT INTO users (id, name, email, emailVerified, createdAt, updatedAt) VALUES ('user', 'Owner', 'fixture@mux.invalid', 0, 1, 1);
        INSERT INTO hub_settings VALUES (1, 'user', 'human', 'http://127.0.0.1:3010', 3010, 'fixture');
        INSERT INTO satellite_invites (digest, expiresAt) VALUES ('unused-invite', 100);
        INSERT INTO bot_profiles VALUES ('w', 'bot', 'Original instructions', 'openai/test');
        INSERT INTO chats (workspaceId, id, created_at) VALUES ('w', 'chat', 1);
        INSERT INTO chat_members VALUES ('chat', 'bot');
        INSERT INTO messages VALUES ('msg', 'chat', 'bot', 'Original message', 14);
        INSERT INTO bot_runs VALUES ('first', 'msg', 'bot', NULL, NULL, 'superseded');
        INSERT INTO bot_runs VALUES ('second', 'msg', 'bot', 'first', 'msg', 'completed');
        INSERT INTO projects VALUES ('project', 'w', 'Project');
        INSERT INTO machines VALUES ('machine', 'token-digest', 'Mac', 1);
        INSERT INTO worktrees VALUES ('worktree', 'project', 'machine', '/example');
        INSERT INTO tasks (workspaceId, id, title, description, status) VALUES ('w', 'task', 'Task', '', 'todo');
        INSERT INTO project_tasks VALUES ('project-task', 'w', 'project', 'task', 'worktree');
        INSERT INTO coding_runs (id, project_id, task_id, status, started_at) VALUES ('coding', 'project', 'task', 'completed', 15);
        INSERT INTO run_events VALUES ('coding', 2, 'output', '"second event"', 17), ('coding', 1, 'output', '"first event"', 16);
        INSERT INTO artifacts VALUES ('bot-file', 'w', NULL, 'bot.bin', 'second', NULL, 'notes.md', 'Markdown', 'text/markdown', '', 15);
        INSERT INTO artifacts VALUES ('code-file', 'w', 'project-task', 'code.bin', NULL, 'coding', 'other.md', 'Markdown', 'text/markdown', '', 16);
        INSERT INTO artifacts VALUES ('standalone', 'other', NULL, 'standalone.bin', NULL, NULL, 'independent.md', 'Markdown', 'text/markdown', '', 17);
        INSERT INTO message_attachments VALUES ('msg', 'bot-file');
      `)
    } finally {
      legacy.close()
    }

    const beforeGit = JSON.parse(originalJournal)
    beforeGit.entries = beforeGit.entries.filter(
      ({ tag }: { tag: string }) => tag < '0008',
    )
    await writeFile(journalPath, JSON.stringify(beforeGit))
    const staged = await connectDatabase(filename, previous)
    staged.close()
    const oldGit = new DatabaseSync(filename)
    try {
      oldGit.exec(`
        INSERT INTO local_checkouts (id, machine_id, git_common_dir) VALUES ('clone', 'machine', '/example/.git');
        UPDATE linked_folders SET local_checkout_id = 'clone' WHERE id = 'worktree';
        INSERT INTO worktrees VALUES ('main', 'clone', '/example', 1), ('sibling', 'clone', '/example-feature', 0);
        INSERT INTO git_remotes VALUES ('old-remote', 'example.com/team/app');
        INSERT INTO checkout_remotes VALUES ('clone', 'origin', 'old-remote');
        UPDATE workspaces SET selectedWorktreeId = 'sibling' WHERE id = 'w';
        INSERT INTO coding_runs (id, project_id, task_id, linked_folder_id, worktree_id, target_machine_id, target_local_path, status, started_at)
          VALUES ('sibling-run', 'project', 'task', 'worktree', 'sibling', 'machine', '/example-feature', 'queued', 20);
        INSERT INTO coding_run_events VALUES ('sibling-run', -2, 'prompt', '"Original queued prompt"', 20);
        UPDATE tasks SET description = 'Edited after queueing' WHERE id = 'task';
      `)
    } finally {
      oldGit.close()
    }

    const migrated = await connectDatabase(filename, 'migrations')
    migrated.close()
    const upgraded = new DatabaseSync(filename, {
      enableForeignKeyConstraints: true,
    })
    try {
      function value(sql: string) {
        const row = upgraded.prepare(sql).get()
        return row && Object.values(row)[0]
      }
      assert.deepEqual(upgraded.prepare('PRAGMA foreign_key_check').all(), [])
      assert.equal(
        value("SELECT workspace_chat_id FROM workspaces WHERE id = 'w'"),
        'chat',
      )
      assert.equal(
        value("SELECT mux_bot_actor_id FROM workspaces WHERE id = 'w'"),
        'bot',
      )
      assert.equal(
        value("SELECT count(*) FROM chats WHERE workspaceId = 'w'"),
        2,
      )
      assert.equal(
        value("SELECT title FROM chats WHERE id = 'chat'"),
        'Workspace Chat',
      )
      assert.equal(
        upgraded
          .prepare(
            "SELECT `notnull` AS required FROM pragma_table_info('chats') WHERE name = 'title'",
          )
          .get()?.required,
        0,
      )
      const codingEvents = upgraded.prepare(
        "SELECT coding_run_id, sequence, kind, payload, occurred_at FROM coding_run_events WHERE coding_run_id = 'coding' ORDER BY sequence",
      )
      codingEvents.setReturnArrays(true)
      assert.deepEqual(codingEvents.all(), [
        ['coding', 1, 'output', '"first event"', 16],
        ['coding', 2, 'output', '"second event"', 17],
      ])
      assert.equal(
        value("SELECT name FROM sqlite_schema WHERE name = 'run_events'"),
        undefined,
      )

      assert.equal(
        value("SELECT actorId FROM users WHERE id = 'user'"),
        'human',
      )
      assert.equal(value("SELECT hub_id FROM workspaces WHERE id = 'w'"), 1)
      assert.equal(
        value(
          "SELECT token_digest FROM satellites WHERE machine_id = 'machine'",
        ),
        'token-digest',
      )
      assert.equal(
        value(
          "SELECT satellite_id FROM satellite_invites WHERE digest = 'unused-invite'",
        ),
        null,
      )
      assert.equal(
        value("SELECT local_folder_id FROM coding_runs WHERE id = 'coding'"),
        'worktree',
      )
      assert.equal(
        value("SELECT target_local_path FROM coding_runs WHERE id = 'coding'"),
        '/example',
      )
      assert.equal(
        value("SELECT worktree_id FROM coding_runs WHERE id = 'coding'"),
        null,
      )
      assert.equal(
        value("SELECT selectedWorktreeId FROM workspaces WHERE id = 'w'"),
        'sibling',
      )
      assert.equal(
        value("SELECT local_folder_id FROM git_worktrees WHERE id = 'main'"),
        'worktree',
      )
      assert.equal(
        value("SELECT local_folder_id FROM git_worktrees WHERE id = 'sibling'"),
        null,
      )
      assert.equal(
        value("SELECT root_path FROM git_worktrees WHERE id = 'sibling'"),
        '/example-feature',
      )
      assert.equal(
        value("SELECT worktree_id FROM coding_runs WHERE id = 'sibling-run'"),
        'sibling',
      )
      assert.equal(
        value(
          "SELECT target_local_path FROM coding_runs WHERE id = 'sibling-run'",
        ),
        '/example-feature',
      )
      assert.equal(
        value(
          "SELECT name FROM git_remotes WHERE git_local_repository_id = 'clone'",
        ),
        'origin',
      )
      assert.equal(value('SELECT count(*) FROM git_remote_urls'), 0)
      assert.equal(
        value(
          "SELECT name FROM sqlite_schema WHERE name IN ('linked_folders', 'worktrees', 'local_checkouts', 'checkout_remotes')",
        ),
        undefined,
      )

      assert.equal(
        value("SELECT preset_key FROM bots WHERE actor_id = 'bot'"),
        'mux',
      )
      assert.equal(
        value('SELECT model FROM bot_configurations WHERE version = 1'),
        'openai/test',
      )
      assert.equal(
        value("SELECT started_at FROM bot_runs WHERE id = 'second'"),
        14,
      )
      assert.equal(
        value("SELECT configuration_version FROM bot_runs WHERE id = 'second'"),
        1,
      )
      assert.equal(
        value("SELECT supersedes_run_id FROM bot_runs WHERE id = 'second'"),
        'first',
      )
      assert.equal(
        value(
          "SELECT artifact_id FROM bot_run_artifacts WHERE bot_run_id = 'second'",
        ),
        'bot-file',
      )
      assert.equal(
        value(
          "SELECT artifact_id FROM coding_run_artifacts WHERE coding_run_id = 'coding'",
        ),
        'code-file',
      )
      assert.equal(
        value(
          "SELECT artifact_id FROM project_task_artifacts WHERE project_task_id = 'project-task'",
        ),
        'code-file',
      )
      assert.equal(
        value(
          "SELECT artifact_id FROM message_attachments WHERE message_id = 'msg'",
        ),
        'bot-file',
      )
      assert.throws(
        () =>
          upgraded.exec(
            "INSERT INTO bot_run_artifacts VALUES ('second', 'standalone')",
          ),
        /workspace reference/,
      )
      assert.throws(
        () =>
          upgraded.exec(
            "INSERT INTO message_attachments VALUES ('msg', 'standalone')",
          ),
        /workspace reference/,
      )
      assert.throws(
        () =>
          upgraded.exec("UPDATE bot_configurations SET model = 'different'"),
        /revisions are immutable/,
      )
      upgraded.exec("DELETE FROM bot_runs WHERE id = 'second'")
      assert.equal(value('SELECT COUNT(*) FROM bot_run_artifacts'), 0)
      assert.equal(value('SELECT COUNT(*) FROM artifacts'), 3)
      assert.equal(value('SELECT COUNT(*) FROM message_attachments'), 1)
    } finally {
      upgraded.close()
    }

    const hub = await connectDatabase(filename, 'migrations')
    try {
      const satellite = {
        name: 'Fixture',
        project: 'Example',
        rootPath: '/example',
        worktreePaths: ['/example', '/example-feature'],
        runs: [],
      }
      let delivered = false
      await deliverPendingRuns(hub, 'machine', {
        snapshot: () => Promise.resolve(satellite),
        project: () =>
          Promise.reject(new Error('The sibling is already registered.')),
        start: (request) => {
          assert.deepEqual(request, {
            id: 'sibling-run',
            taskId: 'task',
            prompt: 'Original queued prompt',
            localPath: '/example-feature',
          })
          delivered = true
          return Promise.resolve({
            ...request,
            status: 'running',
            result: '',
            events: [],
          })
        },
      })
      assert.ok(delivered)
      const active = await assignedRun(hub, 'sibling-run', {
        machineId: 'machine',
      })
      assert.ok(active)
      await syncRun(hub, active.entry, {
        id: 'sibling-run',
        prompt: 'Original queued prompt',
        status: 'completed',
        result: 'Tests passed',
        events: ['Fresh activity'],
      })
      const [finished] = await readRuns(hub, 'w', undefined, 'sibling-run')
      assert.equal(finished.status, 'completed')
      assert.equal(finished.result, 'Tests passed')
      assert.deepEqual(finished.events, ['Fresh activity'])
    } finally {
      hub.close()
    }
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
