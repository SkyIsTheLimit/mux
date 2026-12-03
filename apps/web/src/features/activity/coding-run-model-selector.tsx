import { useQuery } from '@tanstack/react-query'
import { codingModel } from '@mux/protocol'
import { CheckIcon, ChevronDownIcon } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { InputGroupButton } from '@/components/ui/input-group'
import { useWorkspaceRequest } from '@/features/shared/use-workspace-request'

export function CodingRunModelSelector({
  runId,
  value,
  onChange,
}: {
  runId: string
  value?: string
  onChange?: (model: string | undefined) => void
}) {
  const request = useWorkspaceRequest()
  const models = useQuery({
    queryKey: ['coding-models', runId],
    queryFn: async ({ signal }) =>
      codingModel
        .array()
        .parse(await request(`runs/${runId}/models`, undefined, 'GET', signal)),
    enabled: Boolean(onChange),
    retry: false,
  })
  const selected = models.data?.find((model) => model.id === value)
  const label = selected?.name ?? value ?? 'Satellite default'

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <InputGroupButton
            type="button"
            size="xs"
            variant="ghost"
            className="min-w-0 max-w-[65%]"
            aria-label={`Coding model: ${label}`}
            title={
              onChange
                ? label
                : 'Change the model when continuing a completed run'
            }
            disabled={!onChange}
          />
        }
      >
        <span className="truncate">{label}</span>
        <ChevronDownIcon aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuItem onClick={() => onChange?.(undefined)}>
          <CheckIcon
            className={value ? 'invisible' : undefined}
            aria-hidden="true"
          />
          Satellite default
        </DropdownMenuItem>
        {models.isPending && (
          <DropdownMenuItem disabled>
            Loading Satellite models…
          </DropdownMenuItem>
        )}
        {models.isError && (
          <DropdownMenuItem disabled>
            Satellite models unavailable
          </DropdownMenuItem>
        )}
        {models.data?.length === 0 && (
          <DropdownMenuItem disabled>
            No models configured on this Satellite
          </DropdownMenuItem>
        )}
        {models.data?.map(({ id, name }) => (
          <DropdownMenuItem key={id} onClick={() => onChange?.(id)}>
            <CheckIcon
              className={value === id ? undefined : 'invisible'}
              aria-hidden="true"
            />
            <span className="flex min-w-0 flex-col">
              <span>{name}</span>
              <span className="break-all text-xs text-muted-foreground">
                {id}
              </span>
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
