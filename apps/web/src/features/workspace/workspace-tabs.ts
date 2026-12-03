import { ActivityIcon, FileBoxIcon, ListChecksIcon } from 'lucide-react'

export const workspaceTabIcons = {
  Tasks: ListChecksIcon,
  Artifacts: FileBoxIcon,
  Activity: ActivityIcon,
}
export type WorkspaceTab = keyof typeof workspaceTabIcons
export const workspaceTabs = Object.keys(workspaceTabIcons) as WorkspaceTab[]
