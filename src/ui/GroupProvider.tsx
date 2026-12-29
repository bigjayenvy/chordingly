import type { ReactNode } from 'react'
import { GroupContext, useGroupState } from '../group/useGroup'

/** Keeps a group going while its leader moves between screens. */
export function GroupProvider({ children }: { children: ReactNode }) {
  return <GroupContext value={useGroupState()}>{children}</GroupContext>
}
