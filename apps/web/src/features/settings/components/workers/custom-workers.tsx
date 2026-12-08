import { customWorkersQuery } from '../../queries/worker-queries'
import { useQuery } from '@tanstack/react-query'
import { useActiveWorkspace } from '@/features/workspace/hooks/use-workspace-request'

export function CustomWorkers() {
  const { workspaceKey } = useActiveWorkspace()
  const catalog = useQuery(customWorkersQuery(workspaceKey))

  if (catalog.isPending) return <p role="status">Loading custom workers…</p>
  if (catalog.isError) return <p role="alert">{catalog.error.message}</p>

  const { workers, unavailable } = catalog.data
  return (
    <>
      {workers.length ? (
        <ul className="space-y-2">
          {workers.map((worker) => (
            <li key={worker.id} className="space-y-1 rounded-lg border p-3">
              <p className="font-medium">{worker.name}</p>
              {worker.description && (
                <p className="text-muted-foreground">{worker.description}</p>
              )}
              <p className="text-muted-foreground">{worker.satelliteName}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-lg border border-dashed p-3 text-muted-foreground">
          {unavailable.length
            ? 'No custom workers on available Satellites.'
            : 'No custom workers yet.'}
        </p>
      )}
      {unavailable.length > 0 && (
        <p className="text-muted-foreground">
          Unavailable: {unavailable.join(', ')}
        </p>
      )}
    </>
  )
}
