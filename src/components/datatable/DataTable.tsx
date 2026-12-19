import { useEffect, useMemo, useRef } from 'react'
import {
  flexRender,
  functionalUpdate,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  getPaginationRowModel,
  useReactTable,
} from '@tanstack/react-table'
import type { ColumnDef, SortingState } from '@tanstack/react-table'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  GalleryVerticalEnd,
  CalendarDays,
} from 'lucide-react'
import { cn } from '#/lib/utils'
import { columnSortField } from '#/helpers/table-query.helpers'
import type { DataTableColumn, DataTableProps } from '#/types/datatable.types'
import { Checkbox } from '../ui/Checkbox'
import { Button } from '../ui/Button'
import { DataTablePagination } from './DataTablePagination'
import { DataTableActions, DataTableRowMenu } from './DataTableActions'

const interactive =
  'a,button,input,select,textarea,[role="button"],[role="checkbox"],[data-table-interactive]'

// The checkbox and the row's actions stay in view while the columns between
// them scroll sideways. Columns pass under them, so each is painted white, with
// the row's hover and selected tints laid over as a flat gradient.
const pinnedTint =
  'z-1 bg-white bg-linear-to-r group-hover/row:from-muted/30 group-hover/row:to-muted/30 group-data-selected/row:from-primary/5 group-data-selected/row:to-primary/5'
const pinned = (columnId: string) =>
  columnId === '__selection'
    ? cn('sticky left-0', pinnedTint)
    : columnId === '__actions'
      ? cn('sticky right-0', pinnedTint)
      : undefined

export function DataTable<TData>({
  rows,
  columns,
  actions,
  actionType = 'dropdown',
  totalCount = 0,
  table: controller,
  clientSide = false,
  search = '',
  filterRow,
  getRowId,
  getRowClassName,
  selectedIds,
  onSelectionChange,
  canSelectRow,
  canBulkSelectRow,
  selectionDisabled = false,
  onRowClick,
  isLoading = false,
  isFetching = false,
  showPagination = true,
  limitOptions,
  error,
  onRetry,
  emptyContent,
  emptyAction,
  errorContent,
  caption = 'Data table',
  className,
  cellClassName,
}: DataTableProps<TData>) {
  const { state, setPage, setLimit, setSort, resetFilters } = controller
  const filteredRows = useMemo(
    () => (clientSide && filterRow ? rows.filter(filterRow) : rows),
    [clientSide, filterRow, rows],
  )
  const busy = isLoading || isFetching
  const hasError = error !== undefined && error !== null
  const rowClickable = Boolean(onRowClick) && !busy && !hasError

  const selectionEnabled =
    selectedIds !== undefined && onSelectionChange !== undefined

  const rowSelection = useMemo(
    () => Object.fromEntries((selectedIds ?? []).map((id) => [id, true])),
    [selectedIds],
  )

  const tableColumns = useMemo<ColumnDef<TData>[]>(() => {
    // TanStack only lets a column sort when it has an accessor. The server
    // does the sorting here, so a sortable column that only has an id and a
    // cell gets an empty accessor and its header becomes clickable.
    const sortableColumns: ColumnDef<TData>[] = clientSide
      ? columns
      : columns.map((column) =>
          column.enableSorting === true &&
          !('accessorKey' in column) &&
          !('accessorFn' in column)
            ? ({ ...column, accessorFn: () => undefined } as ColumnDef<TData>)
            : column,
        )
    const displayColumns: ColumnDef<TData>[] = actions?.length
      ? [
          ...sortableColumns,
          {
            id: '__actions',
            header: 'Actions',
            enableSorting: false,
            enableGlobalFilter: false,
            cell: ({ row }) => (
              <DataTableActions
                row={row.original}
                rowId={row.id}
                actions={actions}
                actionType={actionType}
                disabled={busy || hasError}
              />
            ),
          },
        ]
      : sortableColumns

    if (!selectionEnabled) return displayColumns

    return [
      {
        id: '__selection',
        enableSorting: false,
        header: ({ table: instance }) => {
          const eligible = instance
            .getRowModel()
            .rows.filter(
              (row) =>
                row.getCanSelect() &&
                (canBulkSelectRow?.(row.original) ?? true),
            )
          const all =
            eligible.length > 0 && eligible.every((row) => row.getIsSelected())
          const some = eligible.some((row) => row.getIsSelected())
          return (
            <Checkbox
              aria-label="Select all selectable rows on this page"
              disabled={busy || selectionDisabled || eligible.length === 0}
              checked={all}
              indeterminate={some && !all}
              onCheckedChange={(checked) => {
                const ids = new Set(selectedIds)
                for (const row of eligible) {
                  if (checked) ids.add(row.id)
                  else ids.delete(row.id)
                }
                onSelectionChange([...ids])
              }}
            />
          )
        },
        cell: ({ row }) =>
          row.getCanSelect() ? (
            <Checkbox
              aria-label={`Select row ${row.id}`}
              disabled={busy || selectionDisabled}
              checked={row.getIsSelected()}
              className="border-gray-300"
              onCheckedChange={(checked) => {
                const ids = new Set(selectedIds)
                if (checked) ids.add(row.id)
                else ids.delete(row.id)
                onSelectionChange([...ids])
              }}
            />
          ) : null,
      },
      ...displayColumns,
    ]
  }, [
    columns,
    clientSide,
    actions,
    actionType,
    selectionEnabled,
    busy,
    hasError,
    selectedIds,
    onSelectionChange,
    canBulkSelectRow,
    selectionDisabled,
  ])

  const sorting: SortingState = useMemo(() => {
    if (!state.sortField || !state.sortType) return []
    const find = (defs: ColumnDef<TData>[]): string | undefined => {
      for (const column of defs) {
        if ('columns' in column && column.columns) {
          const nested = find(column.columns)
          if (nested) return nested
        }
        const id =
          column.id ??
          ('accessorKey' in column
            ? String(column.accessorKey).replace(/\./g, '_')
            : undefined)
        const field = id ? columnSortField(column.meta, id) : undefined
        if (column.enableSorting === true && field === state.sortField)
          return id
      }
    }
    const id = find(columns)
    return id ? [{ id, desc: state.sortType === 'desc' }] : []
  }, [columns, state.sortField, state.sortType])

  const table = useReactTable({
    data: filteredRows,
    columns: tableColumns,
    getRowId,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    globalFilterFn: 'includesString',
    defaultColumn: { enableSorting: false },
    manualPagination: !clientSide,
    manualSorting: !clientSide,
    manualFiltering: !clientSide,
    autoResetPageIndex: false,
    rowCount: clientSide ? undefined : totalCount,
    enableMultiSort: false,
    sortDescFirst: true,
    enableSortingRemoval: true,
    enableRowSelection: (row) =>
      selectionEnabled && (canSelectRow?.(row.original) ?? true),
    state: {
      pagination: {
        pageIndex: showPagination ? state.page - 1 : 0,
        pageSize: showPagination
          ? state.limit
          : Math.max(filteredRows.length, 1),
      },
      sorting,
      rowSelection,
      globalFilter: search,
    },
    onSortingChange: (updater) => {
      if (busy) return
      const next = functionalUpdate(updater, sorting).at(0)
      if (!next) return setSort(null, null)
      const column = table.getColumn(next.id)
      if (!column) return
      const field = columnSortField(column.columnDef.meta, column.id)
      setSort(field, next.desc ? 'desc' : 'asc')
    },
  })

  const matchingCount = clientSide
    ? table.getFilteredRowModel().rows.length
    : totalCount

  const visibleRows = table.getRowModel().rows
  const previousFilter = useRef({ search, filterRow, clientSide })

  useEffect(() => {
    const previous = previousFilter.current
    previousFilter.current = { search, filterRow, clientSide }
    if (!clientSide) return
    if (
      previous.search !== search ||
      previous.filterRow !== filterRow ||
      !previous.clientSide
    ) {
      setPage(1)
      return
    }
    const lastPage = Math.max(1, Math.ceil(matchingCount / state.limit))
    if (state.page > lastPage) setPage(lastPage)
  }, [
    clientSide,
    search,
    filterRow,
    matchingCount,
    state.page,
    state.limit,
    setPage,
  ])

  const leafCount = table.getVisibleLeafColumns().length
  const showSkeleton = isLoading && rows.length === 0
  const showFetchingShimmer = busy && rows.length > 0

  return (
    <section
      className={cn('min-w-0 font-sans', className)}
      aria-label={caption}
      aria-busy={busy}
    >
      <div className={cn('relative')}>
        <div
          className={cn(
            'overflow-x-auto bg-white! h-full rounded-2xl p-1 border border-border',
            hasError && !busy && 'min-h-70',
          )}
        >
          <table className="w-full text-left text-sm">
            <caption className="sr-only">{caption}</caption>
            <thead className="border-b border-border text-sm font-heading text-black">
              {table.getHeaderGroups().map((group) => (
                <tr key={group.id}>
                  {group.headers.map((header) => {
                    const sorted = header.column.getIsSorted()
                    return (
                      <th
                        key={header.id}
                        colSpan={header.colSpan}
                        scope="col"
                        aria-sort={
                          header.column.getCanSort()
                            ? sorted === 'desc'
                              ? 'descending'
                              : sorted === 'asc'
                                ? 'ascending'
                                : 'none'
                            : undefined
                        }
                        className={cn(
                          'whitespace-nowrap p-3 text-center font-medium first:text-start last:text-end only:text-start',
                          // Without a floor, a wrapping column collapses to one letter per line on
                          // narrow screens. Columns can raise or lower it through headerClassName.
                          header.column.id === '__selection'
                            ? 'w-12'
                            : 'min-w-28',
                          pinned(header.column.id),
                          (header.column.columnDef as DataTableColumn<TData>)
                            .headerClassName,
                        )}
                      >
                        {!header.isPlaceholder &&
                          (header.column.getCanSort() ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={header.column.getToggleSortingHandler()}
                              className="inline-flex items-center gap-2 rounded-sm outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                            >
                              {flexRender(
                                header.column.columnDef.header,
                                header.getContext(),
                              )}

                              {sorted === 'desc' ? (
                                <ArrowDown
                                  className="size-3.5 text-primary"
                                  aria-hidden="true"
                                />
                              ) : sorted === 'asc' ? (
                                <ArrowUp
                                  className="size-3.5 text-primary"
                                  aria-hidden="true"
                                />
                              ) : (
                                <ArrowUpDown
                                  className="size-3.5 opacity-50"
                                  aria-hidden="true"
                                />
                              )}
                            </button>
                          ) : (
                            flexRender(
                              header.column.columnDef.header,
                              header.getContext(),
                            )
                          ))}
                      </th>
                    )
                  })}
                </tr>
              ))}
            </thead>
            <tbody className="divide-y divide-border/60">
              {showSkeleton
                ? Array.from({ length: state.limit }, (_, index) => (
                    <tr key={index} aria-hidden="true">
                      {Array.from({ length: leafCount }, (_cell, cell) => (
                        <td key={cell} className="px-4 py-4">
                          <div className="h-4 min-w-8 animate-pulse rounded bg-muted" />
                        </td>
                      ))}
                    </tr>
                  ))
                : visibleRows.length > 0 &&
                  visibleRows.map((row) => (
                    <DataTableRowMenu
                      key={row.id}
                      row={row.original}
                      actions={actions ?? []}
                      disabled={busy || hasError}
                    >
                      <tr
                        data-selected={
                          selectionEnabled && row.getIsSelected()
                            ? ''
                            : undefined
                        }
                        tabIndex={rowClickable ? 0 : undefined}
                        className={cn(
                          'group/row transition-colors hover:bg-muted/30 data-selected:bg-primary/5',
                          rowClickable &&
                            'cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
                          getRowClassName?.(row.original),
                        )}
                        onClick={(event) => {
                          if (
                            !rowClickable ||
                            (event.target instanceof Element &&
                              event.target.closest(interactive))
                          )
                            return
                          onRowClick?.(row.original)
                        }}
                        onKeyDown={(event) => {
                          if (
                            !rowClickable ||
                            event.target !== event.currentTarget ||
                            (event.key !== 'Enter' && event.key !== ' ')
                          )
                            return
                          event.preventDefault()
                          onRowClick?.(row.original)
                        }}
                      >
                        {row.getVisibleCells().map((cell) => {
                          const columnCellClassName = (
                            cell.column.columnDef as DataTableColumn<TData>
                          ).cellClassName
                          // The whole checkbox cell ticks the row, so a near
                          // miss on the checkbox does not open the row instead.
                          const tickable =
                            cell.column.id === '__selection' &&
                            row.getCanSelect() &&
                            !busy &&
                            !selectionDisabled

                          return (
                            <td
                              key={cell.id}
                              onClick={
                                tickable
                                  ? (event) => {
                                      event.stopPropagation()
                                      if (
                                        event.target instanceof Element &&
                                        event.target.closest(interactive)
                                      )
                                        return
                                      const ids = new Set(selectedIds)
                                      if (ids.has(row.id)) ids.delete(row.id)
                                      else ids.add(row.id)
                                      onSelectionChange?.([...ids])
                                    }
                                  : undefined
                              }
                              className={cn(
                                tickable && 'cursor-pointer',
                                'whitespace-nowrap px-3 py-1.5 text-center first:text-start last:text-end only:text-start',
                                pinned(cell.column.id),
                                typeof cellClassName === 'function'
                                  ? cellClassName(row.original)
                                  : cellClassName,
                                typeof columnCellClassName === 'function'
                                  ? columnCellClassName(row.original)
                                  : columnCellClassName,
                              )}
                            >
                              {/* The tick box and the row's actions are
                                  defined above with values that change, so
                                  as components they would be new ones at
                                  every such change and each row would lose
                                  its open menu and its focus. Called, they
                                  stay the same button and box. */}
                              {typeof cell.column.columnDef.cell ===
                                'function' &&
                              (cell.column.id === '__selection' ||
                                cell.column.id === '__actions')
                                ? cell.column.columnDef.cell(cell.getContext())
                                : flexRender(
                                    cell.column.columnDef.cell,
                                    cell.getContext(),
                                  )}
                            </td>
                          )
                        })}
                      </tr>
                    </DataTableRowMenu>
                  ))}

              {!showSkeleton && visibleRows.length === 0 && (
                <tr>
                  <td
                    colSpan={Math.max(1, leafCount)}
                    className="px-4 py-12 text-center text-muted-foreground"
                  >
                    <div className="flex flex-col w-full items-center justify-center gap-2">
                      {emptyContent ?? 'No records found.'}
                      {/* Side by side when there is room, stacked when not. */}
                      {(emptyAction || resetFilters) && (
                        <div className="flex flex-wrap items-center justify-center gap-2">
                          {emptyAction}
                          {resetFilters && (
                            <Button
                              type="button"
                              variant="outline"
                              onClick={resetFilters}
                              disabled={busy || hasError}
                            >
                              Clear Filters
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {hasError && !busy && (
          <div
            role="alert"
            className="absolute inset-1 z-10 flex flex-col items-center justify-center rounded-2xl bg-background/50 p-6 text-center backdrop-blur-[1px]"
          >
            <div className="relative mb-4 flex size-16 shrink-0 items-center justify-center">
              <div
                className="absolute inset-0 rounded-full border-2 border-destructive/15"
                aria-hidden="true"
              />
              <div className="flex size-10 items-center justify-center rounded-xl border border-destructive/20 bg-card text-destructive shadow-sm">
                <GalleryVerticalEnd className="size-5" aria-hidden="true" />
              </div>
            </div>
            <p className="font-heading text-lg font-semibold text-foreground">
              Unable to load records
            </p>
            <div className="mt-2 text-sm text-muted-foreground">
              {errorContent ?? 'Please try again.'}
            </div>
            {onRetry && (
              <Button className="mt-4" variant="outline" onClick={onRetry}>
                Retry
              </Button>
            )}
          </div>
        )}

        {showFetchingShimmer && (
          <div
            className="pointer-events-none absolute inset-0 z-10 overflow-hidden rounded-2xl backdrop-blur-[1px] bg-muted/30 motion-safe:animate-pulse"
            aria-hidden="true"
          >
            <div className="absolute inset-x-0 top-0 h-0.5 overflow-hidden bg-primary/15">
              <div className="h-full w-1/3 rounded-full bg-primary/70 motion-safe:animate-[datatable-loading_1.5s_ease-in-out_infinite] motion-reduce:w-full" />
            </div>
          </div>
        )}

        {busy && rows.length === 0 && (
          <div
            className="absolute inset-1 z-10 flex flex-col items-center justify-center rounded-2xl bg-background/50 p-6 text-center backdrop-blur-[1px]"
            role="status"
            aria-live="polite"
          >
            <div className="relative mb-4 flex size-16 shrink-0 items-center justify-center">
              <div
                className="absolute inset-0 rounded-full border-2 border-primary/15 border-t-primary motion-safe:animate-spin"
                aria-hidden="true"
              />
              <div className="flex size-10 items-center justify-center rounded-xl border border-primary/20 bg-card text-primary shadow-sm">
                <CalendarDays className="size-5" aria-hidden="true" />
              </div>
            </div>
            <p className="font-heading text-lg font-semibold text-foreground">
              Loading records
            </p>
            <p className="mt-2 text-sm text-muted-foreground">Please wait…</p>
          </div>
        )}
      </div>
      {showPagination && (
        <DataTablePagination
          state={state}
          totalCount={matchingCount}
          rowCount={visibleRows.length}
          disabled={busy}
          setPage={setPage}
          limitOptions={limitOptions}
          setLimit={setLimit}
        />
      )}
    </section>
  )
}
