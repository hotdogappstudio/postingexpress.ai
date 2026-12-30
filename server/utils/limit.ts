/** Runs at most `concurrency` of the queued functions at a time. */
export function createLimit(concurrency: number) {
  let active = 0
  const queue: (() => void)[] = []
  const next = () => {
    if (active >= concurrency || !queue.length) return
    active++
    queue.shift()!()
  }
  return <T>(fn: () => Promise<T>): Promise<T> => new Promise<T>((resolve, reject) => {
    queue.push(() => fn().then(resolve, reject).finally(() => { active--; next() }))
    next()
  })
}
