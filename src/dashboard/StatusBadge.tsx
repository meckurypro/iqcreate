// src/dashboard/StatusBadge.tsx
import { statusLabel } from '../lib'
import type { ProjectStatus } from '../lib'

export default function StatusBadge({ status }: { status: ProjectStatus }) {
  return <span className={`badge badge-${status}`}>{statusLabel[status]}</span>
}
