// The server middleware already verified the session and loaded the account for this
// page request; put it in state so it is rendered and serialized to the client.
export default defineNuxtPlugin(() => {
  useAuth().me.value = useRequestEvent()?.context.me ?? null
})
