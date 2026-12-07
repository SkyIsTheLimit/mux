export type TaskProjectOption = {
  id: string
  name: string
  worktrees?: readonly {
    id: string
    localPath: string
    machine?: string
    online?: boolean
  }[]
}
