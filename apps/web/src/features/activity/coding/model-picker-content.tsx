import { useState } from 'react'
import type { Ref } from 'react'
import type { CodingModelCatalog as Catalog } from '@mux/protocol'
import { ArrowLeftIcon, CheckIcon, ChevronRightIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'

const providerOf = (id: string) => id.split('/')[0]
const emptyModels: Catalog['models'] = []

export function CodingModelPickerContent({
  catalog,
  loading,
  unavailable,
  value,
  recent,
  onSelect,
  searchRef,
}: {
  catalog?: Catalog
  loading: boolean
  unavailable: boolean
  value?: string
  recent: string[]
  onSelect: (value: string | undefined) => void
  searchRef?: Ref<HTMLInputElement>
}) {
  const [query, setQuery] = useState('')
  const [provider, setProvider] = useState<string>()
  const models = catalog?.models ?? emptyModels
  const providers = [...new Set(models.map(({ id }) => providerOf(id)))].sort()
  const selectedRecently = recent.flatMap((id) => {
    const model = models.find((item) => item.id === id)
    return model ? [model] : []
  })
  const search = query.trim().toLowerCase()
  const filtered = search
    ? models.filter(({ id, name }) =>
        search
          .split(/\s+/)
          .every((word) => (id + ' ' + name).toLowerCase().includes(word)),
      )
    : models.filter(({ id }) => providerOf(id) === provider)
  const defaultLabel = catalog?.defaultModel
    ? `Satellite Default (${catalog.defaultModel})`
    : 'Satellite Default'

  function modelButton({ id, name }: Catalog['models'][number]) {
    return (
      <Button
        key={id}
        type="button"
        variant="ghost"
        aria-pressed={value === id}
        className="h-auto w-full justify-between gap-2 py-2 text-left"
        onClick={() => onSelect(id)}
      >
        <span className="min-w-0 whitespace-normal wrap-anywhere">
          <span className="block">{name}</span>
          {(!provider || search) && name !== id && (
            <span className="block text-xs text-muted-foreground">{id}</span>
          )}
        </span>
        {value === id && <CheckIcon aria-hidden="true" />}
      </Button>
    )
  }

  return (
    <div className="flex min-h-0 flex-col gap-2">
      {provider && (
        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Back to providers"
            onClick={() => {
              setProvider(undefined)
              setQuery('')
            }}
          >
            <ArrowLeftIcon aria-hidden="true" />
          </Button>
          <h3 className="min-w-0 truncate font-medium">{provider}</h3>
        </div>
      )}
      <Input
        ref={searchRef}
        type="search"
        aria-label="Search models"
        placeholder="Search models"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <div className="min-h-0 overflow-y-auto overscroll-contain">
        {search || provider ? (
          <section aria-label={search ? 'Search results' : provider}>
            {filtered.length ? (
              filtered.map(modelButton)
            ) : (
              <p className="px-2 py-3 text-sm text-muted-foreground">
                {loading
                  ? 'Loading Satellite models…'
                  : unavailable
                    ? 'Satellite models unavailable'
                    : 'No matching models'}
              </p>
            )}
          </section>
        ) : (
          <>
            <Button
              type="button"
              variant="ghost"
              aria-pressed={!value}
              className="h-auto w-full justify-between gap-2 py-2 text-left"
              onClick={() => onSelect(undefined)}
            >
              <span className="min-w-0 whitespace-normal wrap-anywhere">
                {defaultLabel}
              </span>
              {!value && <CheckIcon aria-hidden="true" />}
            </Button>
            {selectedRecently.length > 0 && (
              <section aria-label="Recently Selected">
                <Separator className="my-1" />
                <h3 className="px-2 py-1 text-xs text-muted-foreground">
                  Recently Selected
                </h3>
                {selectedRecently.map(modelButton)}
              </section>
            )}
            <section aria-label="Providers">
              <Separator className="my-1" />
              <h3 className="px-2 py-1 text-xs text-muted-foreground">
                Providers
              </h3>
              {providers.map((name) => (
                <Button
                  key={name}
                  type="button"
                  variant="ghost"
                  className="w-full justify-between"
                  onClick={() => setProvider(name)}
                >
                  {name}
                  <ChevronRightIcon aria-hidden="true" />
                </Button>
              ))}
              {!providers.length && (
                <p className="px-2 py-3 text-sm text-muted-foreground">
                  {loading
                    ? 'Loading Satellite models…'
                    : unavailable
                      ? 'Satellite models unavailable'
                      : 'No models configured on this Satellite'}
                </p>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  )
}
