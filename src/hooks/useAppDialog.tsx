/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useId, useState, useCallback, useMemo, useRef, type FormEvent, type ReactNode } from 'react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { buttonVariants } from '@/components/ui/button-variants.js'

interface AlertDialogState {
  type: 'alert'
  title?: string
  message: string
}

interface ConfirmDialogState {
  type: 'confirm'
  title?: string
  message: string
  confirmLabel: string
  cancelLabel: string
  variant: 'default' | 'destructive'
}

interface PromptDialogState {
  type: 'prompt'
  title: string
  label: string
  confirmLabel: string
  cancelLabel: string
  requiredMessage: string
}

type DialogState = AlertDialogState | ConfirmDialogState | PromptDialogState

interface AppDialogContextValue {
  alert: (message: string, title?: string) => Promise<void>
  confirm: (message: string, options?: ConfirmOptions) => Promise<boolean>
  prompt: (message: string, options?: PromptOptions) => Promise<string | null>
}

interface PromptOptions {
  title?: string
  defaultValue?: string
  confirmLabel?: string
  cancelLabel?: string
  requiredMessage?: string
}

interface ConfirmOptions {
  title?: string
  confirmLabel?: string
  cancelLabel?: string
  variant?: 'default' | 'destructive'
}

const AppDialogContext = createContext<AppDialogContextValue | null>(null)

export function AppDialogProvider({ children }: { children: ReactNode }) {
  const [dialog, setDialog] = useState<DialogState | null>(null)
  const resolveRef = useRef<((value: unknown) => void) | null>(null)
  const [promptValue, setPromptValue] = useState('')
  const [promptError, setPromptError] = useState('')
  const promptInputId = useId()

  const alert = useCallback((message: string, title?: string) => {
    return new Promise<void>((resolve) => {
      resolveRef.current = resolve
      setDialog({ type: 'alert', message, title })
    })
  }, [])

  const confirm = useCallback((message: string, options?: ConfirmOptions) => {
    return new Promise<boolean>((resolve) => {
      resolveRef.current = resolve
      setDialog({
        type: 'confirm',
        message,
        title: options?.title,
        confirmLabel: options?.confirmLabel ?? 'Xác nhận',
        cancelLabel: options?.cancelLabel ?? 'Hủy',
        variant: options?.variant ?? 'default',
      })
    })
  }, [])

  // cng-cd7p: hộp nhập thay window.prompt — trả chuỗi đã cắt khoảng trắng, hoặc null khi bấm Hủy/Escape.
  const prompt = useCallback((message: string, options?: PromptOptions) => {
    return new Promise<string | null>((resolve) => {
      resolveRef.current = resolve as (value: unknown) => void
      setPromptValue(options?.defaultValue ?? '')
      setPromptError('')
      setDialog({
        type: 'prompt',
        title: options?.title ?? message,
        label: message,
        confirmLabel: options?.confirmLabel ?? 'Lưu',
        cancelLabel: options?.cancelLabel ?? 'Hủy',
        requiredMessage: options?.requiredMessage ?? 'Vui lòng nhập nội dung.',
      })
    })
  }, [])

  const handlePromptResult = useCallback((result: string | null) => {
    setDialog(null)
    resolveRef.current?.(result)
    resolveRef.current = null
  }, [])

  const handlePromptSubmit = useCallback((event: FormEvent<HTMLFormElement>, requiredMessage: string) => {
    event.preventDefault()
    const value = promptValue.trim()
    if (!value) {
      setPromptError(requiredMessage)
      return
    }
    handlePromptResult(value)
  }, [handlePromptResult, promptValue])

  const handleClose = useCallback(() => {
    setDialog(null)
    resolveRef.current?.(undefined)
    resolveRef.current = null
  }, [])

  const handleConfirm = useCallback((result: boolean) => {
    setDialog(null)
    resolveRef.current?.(result)
    resolveRef.current = null
  }, [])

  const value = useMemo(() => ({ alert, confirm, prompt }), [alert, confirm, prompt])

  return (
    <AppDialogContext.Provider value={value}>
      {children}

      {dialog?.type === 'alert' && (
        <AlertDialog open onOpenChange={() => handleClose()}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{dialog.title ?? 'Thông báo'}</AlertDialogTitle>
              <AlertDialogDescription className="whitespace-pre-line">{dialog.message}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogAction onClick={handleClose}>OK</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}

      {dialog?.type === 'confirm' && (
        <AlertDialog open onOpenChange={() => handleConfirm(false)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{dialog.title ?? 'Xác nhận'}</AlertDialogTitle>
              <AlertDialogDescription>{dialog.message}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel onClick={() => handleConfirm(false)}>
                {dialog.cancelLabel}
              </AlertDialogCancel>
              <AlertDialogAction
                className={dialog.variant === 'destructive' ? 'bg-ds-destructive text-ds-text-inverse hover:bg-ds-destructive/90' : undefined}
                onClick={() => handleConfirm(true)}
              >
                {dialog.confirmLabel}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}

      {dialog?.type === 'prompt' && (
        <AlertDialog open onOpenChange={(open) => { if (!open) handlePromptResult(null) }}>
          <AlertDialogContent aria-describedby={undefined}>
            <form className="grid gap-4" noValidate onSubmit={(event) => handlePromptSubmit(event, dialog.requiredMessage)}>
              <AlertDialogHeader>
                <AlertDialogTitle>{dialog.title}</AlertDialogTitle>
              </AlertDialogHeader>
              <div className="grid gap-1.5">
                <label htmlFor={promptInputId} className="text-sm font-medium text-ds-text-primary">{dialog.label}</label>
                <input
                  id={promptInputId}
                  name="prompt-value"
                  type="text"
                  autoComplete="off"
                  autoFocus
                  value={promptValue}
                  onChange={(event) => {
                    setPromptValue(event.target.value)
                    if (promptError) setPromptError('')
                  }}
                  aria-invalid={promptError ? true : undefined}
                  aria-describedby={promptError ? promptInputId + '-error' : undefined}
                  className="h-9 pointer-coarse:h-11 w-full rounded-md border border-ds-border-subtle bg-ds-surface-card px-3 text-sm text-ds-text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-accent-ring aria-[invalid=true]:border-ds-destructive"
                />
                {promptError ? (
                  <p id={promptInputId + '-error'} role="alert" className="text-sm text-ds-destructive">{promptError}</p>
                ) : null}
              </div>
              <AlertDialogFooter>
                <AlertDialogCancel type="button" onClick={() => handlePromptResult(null)}>
                  {dialog.cancelLabel}
                </AlertDialogCancel>
                <button type="submit" className={buttonVariants()}>
                  {dialog.confirmLabel}
                </button>
              </AlertDialogFooter>
            </form>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </AppDialogContext.Provider>
  )
}

export function useAppDialog(): AppDialogContextValue {
  const ctx = useContext(AppDialogContext)
  if (!ctx) throw new Error('useAppDialog must be used within AppDialogProvider')
  return ctx
}
