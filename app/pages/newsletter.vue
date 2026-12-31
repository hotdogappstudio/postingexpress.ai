<script setup lang="ts">
useSeoPage({ title: 'Newsletter — PostingExpress.ai', description: 'Your PostingExpress.ai newsletter subscription.', path: '/newsletter', noindex: true })

const route = useRoute()
const messages: Record<string, { title: string; body: string }> = {
  confirmed: { title: phrase('You are subscribed'), body: phrase('Thanks for confirming. We will email you when new SEO and GEO guides are published.') },
  unsubscribed: { title: phrase('You are unsubscribed'), body: phrase('You will not get any more newsletter emails from us. You can sign up again any time on the Learn page.') },
  invalid: { title: phrase('This link does not work'), body: phrase('It may have expired or already been used. You can sign up again on the Learn page.') }
}
const msg = computed(() => messages[String(route.query.state)] ?? messages.invalid!)
</script>

<template>
  <main class="px-4 py-20">
    <div class="mx-auto max-w-lg rounded-3xl border border-border bg-white p-10 text-center">
      <h1 class="text-2xl font-extrabold">{{ tx(msg.title) }}</h1>
      <p class="mt-3 text-muted-foreground">{{ tx(msg.body) }}</p>
      <NuxtLinkLocale to="/learn" class="mt-6 inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-bold text-white shadow-pop">{{ tx('Browse the guides') }}</NuxtLinkLocale>
    </div>
  </main>
</template>
