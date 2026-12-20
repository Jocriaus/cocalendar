import type { QueryKey } from '@tanstack/react-query'
import { useLoadingStore } from '#/stores'
import { queryClient } from '#/lib/query-client'
import { getAxiosErrorMessage, normalizeErrorMessage } from '#/helpers'
import type { SafeMutateOptions, SafeMutateResult } from '#/types'

export type UnwrapData<T> = T extends Blob
  ? T
  : T extends { data: infer D }
    ? D extends undefined
      ? T
      : D
    : T

/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyFn = (...args: any[]) => Promise<any>
type FnArg<F extends AnyFn> = Parameters<F>[0]
type FnRaw<F extends AnyFn> = Awaited<ReturnType<F>>

function isSafeMutateOptions(obj: unknown): obj is SafeMutateOptions {
  if (typeof obj !== 'object' || obj === null) return false
  const keys = Object.keys(obj)
  return (
    keys.length > 0 &&
    keys.every((k) => k === 'invalidate' || k === 'returnHeader')
  )
}

export interface SafeMutateFunction {
  // safeMutate(fn, options?) – functions that take no argument
  <F extends () => Promise<any>>(
    fn: F,
    options?: SafeMutateOptions,
  ): Promise<SafeMutateResult<UnwrapData<FnRaw<F>>, FnRaw<F>>>

  // safeMutate(fn, args, options?) – functions that take an argument,
  // including mutateAsync and unions like `isEdit ? update : create`
  <F extends AnyFn>(
    fn: F,
    args: FnArg<F>,
    options?: SafeMutateOptions,
  ): Promise<SafeMutateResult<UnwrapData<FnRaw<F>>, FnRaw<F>>>
}

async function safeMutateImpl(
  fn: AnyFn,
  argsOrOptions?: unknown,
  maybeOptions?: SafeMutateOptions,
): Promise<SafeMutateResult<any, any>> {
  const { showLoading, hideLoading } = useLoadingStore.getState()
  let actualArgs: unknown
  let options: SafeMutateOptions | undefined

  if (maybeOptions !== undefined) {
    actualArgs = argsOrOptions
    options = maybeOptions
  } else if (isSafeMutateOptions(argsOrOptions)) {
    actualArgs = undefined
    options = argsOrOptions
  } else {
    actualArgs = argsOrOptions
    options = undefined
  }

  showLoading()

  try {
    const result = actualArgs !== undefined ? await fn(actualArgs) : await fn()

    if (options?.invalidate) {
      const raw = options.invalidate
      if (!Array.isArray(raw) || raw.length > 0) {
        const keys: QueryKey[] =
          Array.isArray(raw) && raw.length > 0 && Array.isArray(raw[0])
            ? (raw as QueryKey[])
            : [raw as QueryKey]

        try {
          await Promise.all(
            keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
          )
        } catch (err) {
          if (process.env.NODE_ENV !== 'production') {
            console.warn('Failed to invalidate queries:', err)
          }
        }
      }
    }

    const dataPayload: any =
      result instanceof Blob
        ? result
        : typeof result === 'object' &&
            result !== null &&
            'data' in result &&
            (result as { data?: unknown }).data !== undefined
          ? (result as { data?: unknown }).data
          : result

    let message: string | undefined
    if (typeof result === 'object' && result !== null) {
      const obj = result as Record<string, unknown>
      if (typeof obj.message === 'string') {
        message = obj.message
      } else if (
        typeof obj.data === 'object' &&
        obj.data !== null &&
        typeof (obj.data as Record<string, unknown>).message === 'string'
      ) {
        message = (obj.data as Record<string, unknown>).message as string
      }
    }

    return {
      success: true,
      message,
      result: dataPayload,
      header: options?.returnHeader ? result : null,
    }
  } catch (error) {
    const parsedMessage = getAxiosErrorMessage(error)

    return {
      success: false,
      message: normalizeErrorMessage(parsedMessage),
      error,
    }
  } finally {
    hideLoading()
  }
}

export const safeMutate = safeMutateImpl as SafeMutateFunction

export function useSafeMutate() {
  return { safeMutate }
}
