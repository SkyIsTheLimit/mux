import { useRef, useState } from 'react'
import { ChevronUpIcon } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { codingModelCatalog } from '@mux/protocol'
import {
  Drawer,
  DrawerContent,
  DrawerTitle,
  DrawerTrigger,
} from '@mux/ui/drawer'
import { InputGroupButton } from '@mux/ui/input-group'
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@mux/ui/popover'
import { useWorkspaceClient } from '@/features/workspace/hooks/use-workspace-request'
import { useMobile } from '@/features/workspace/hooks/use-mobile'
import { CodingModelPickerContent } from '@mux/core/coding-agents/components'

const recentKey = 'mux.recent-coding-models'
function readRecent(): string[] {
  try {
    const stored: unknown = JSON.parse(
      window.localStorage.getItem(recentKey) ?? '[]',
    )
    return Array.isArray(stored)
      ? stored
          .filter((item): item is string => typeof item === 'string')
          .slice(0, 5)
      : []
  } catch {
    return []
  }
}

export function CodingRunModelSelector({
  runId,
  value,
  onChange,
}: {
  runId: string
  value?: string
  onChange?: (model: string | undefined) => void
}) {
  const { request, workspaceKey } = useWorkspaceClient()
  const mobile = useMobile()
  const [open, setOpen] = useState(false)
  const [recent, setRecent] = useState<string[]>([])
  const heading = useRef<HTMLHeadingElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const models = useQuery({
    queryKey: ['coding-models', runId, workspaceKey],
    queryFn: async ({ signal }) =>
      codingModelCatalog.parse(
        await request(`runs/${runId}/models`, undefined, 'GET', signal),
      ),
    retry: false,
  })
  const selected = models.data?.models.find((item) => item.id === value)
  const defaultModel = models.data?.defaultModel
  const defaultLabel = defaultModel
    ? `Satellite Default (${defaultModel})`
    : 'Satellite Default'
  const label = selected?.name ?? value ?? defaultLabel

  function changeOpen(next: boolean) {
    if (next) setRecent(readRecent())
    setOpen(next)
  }

  function select(id: string | undefined) {
    if (id) {
      const next = [id, ...recent.filter((model) => model !== id)].slice(0, 5)
      setRecent(next)
      try {
        window.localStorage.setItem(recentKey, JSON.stringify(next))
      } catch {
        // Selection still works when browser storage is unavailable.
      }
    }
    onChange?.(id)
    setOpen(false)
  }

  const trigger = (
    <InputGroupButton
      type="button"
      size="xs"
      variant="ghost"
      className="min-w-0 max-w-[65%]"
      aria-label={`Coding model: ${label}`}
      title={
        onChange ? label : 'Change the model when continuing a completed run'
      }
      disabled={!onChange}
    >
      <span className="truncate">{label}</span>
      <ChevronUpIcon aria-hidden="true" />
    </InputGroupButton>
  )
  const content = open && (
    <CodingModelPickerContent
      catalog={models.data}
      loading={models.isPending}
      unavailable={models.isError}
      value={value}
      recent={recent}
      onSelect={select}
      searchRef={search}
    />
  )

  return mobile ? (
    <Drawer open={open} onOpenChange={changeOpen}>
      <DrawerTrigger render={trigger} />
      <DrawerContent
        initialFocus={heading}
        className="h-[min(32rem,calc(100dvh-5rem))]"
      >
        <div className="flex min-h-0 flex-1 flex-col gap-3 px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <DrawerTitle ref={heading} tabIndex={-1} className="shrink-0">
            Coding model
          </DrawerTitle>
          {content}
        </div>
      </DrawerContent>
    </Drawer>
  ) : (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger render={trigger} />
      <PopoverContent
        side="top"
        align="start"
        initialFocus={search}
        className="max-h-[min(27rem,var(--available-height))] w-[min(22rem,calc(100vw-2rem))]"
      >
        <PopoverTitle className="sr-only">Coding model</PopoverTitle>
        {content}
      </PopoverContent>
    </Popover>
  )
}
