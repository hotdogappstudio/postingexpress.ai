let timer: ReturnType<typeof setTimeout> | undefined

/** A short "that worked" message at the bottom of the admin area. It goes away by itself. */
export const useAdminNotice = () => {
  const notice = useState<string>('admin-notice', () => '')
  const say = (message: string) => {
    notice.value = message
    clearTimeout(timer)
    timer = setTimeout(() => { notice.value = '' }, 6000)
  }
  return { notice, say }
}
