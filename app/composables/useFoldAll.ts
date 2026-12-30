/** Page-wide fold state: every collapsible DashCard follows it when `tick` changes. */
export const useFoldAll = () => useState<{ open: boolean; tick: number }>('fold-all', () => ({ open: true, tick: 0 }))

export function setFoldAll(open: boolean) {
  const state = useFoldAll()
  state.value = { open, tick: state.value.tick + 1 }
}
