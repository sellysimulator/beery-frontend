import type { ReactElement } from 'react'

export interface HistoryTableHeadProps {
  /** The column headings, left to right. Each is unique within its table. */
  columns: readonly string[]
}

/** The header row of the profile's two history tables, "Your games" and "Games you hosted". */
export function HistoryTableHead({ columns }: HistoryTableHeadProps): ReactElement {
  return (
    <thead>
      <tr className="bg-surface-sunken">
        {columns.map((column) => (
          <th key={column} scope="col" className="px-3 py-2">
            {column}
          </th>
        ))}
      </tr>
    </thead>
  )
}

export default HistoryTableHead
