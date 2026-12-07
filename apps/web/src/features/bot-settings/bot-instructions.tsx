import { useRef } from 'react'
import type { ReactElement } from 'react'
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  Drawer,
  DrawerContent,
  DrawerTitle,
  DrawerTrigger,
} from '@/components/ui/drawer'
import { BotSettingsEditor } from './bot-settings-editor'

export function BotInstructions({
  workspaceKey,
  botId,
  mobile,
  open,
  onOpenChange,
  trigger,
}: {
  workspaceKey: string
  botId?: string
  mobile: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  trigger: ReactElement
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  const editor = open && (
    <BotSettingsEditor
      workspaceKey={workspaceKey}
      botId={botId}
      onClose={() => onOpenChange(false)}
    />
  )
  if (mobile)
    return (
      <Drawer open={open} onOpenChange={onOpenChange} disablePointerDismissal>
        <DrawerTrigger render={trigger} />
        <DrawerContent
          initialFocus={heading}
          className="h-[min(42rem,calc(100dvh-6rem))]"
        >
          <div className="flex min-h-0 flex-1 flex-col gap-4 px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <DrawerTitle ref={heading} tabIndex={-1} className="shrink-0">
              Bot settings
            </DrawerTitle>
            {editor}
          </div>
        </DrawerContent>
      </Drawer>
    )

  return (
    <Dialog open={open} onOpenChange={onOpenChange} disablePointerDismissal>
      <DialogTrigger render={trigger} />
      <DialogContent
        showCloseButton={false}
        initialFocus={heading}
        className="flex h-[min(38rem,calc(100dvh-2rem))] flex-col sm:max-w-lg"
      >
        <DialogTitle ref={heading} tabIndex={-1} className="shrink-0">
          Bot settings
        </DialogTitle>
        {editor}
      </DialogContent>
    </Dialog>
  )
}
