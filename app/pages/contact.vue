<script setup lang="ts">
// The title and description are written in shared/utils/sitePages.ts. Staff can change them in the admin area (Website → Pages).
const site = useSiteUrl()
const pageUrl = pageAddress(site, '/contact', useAddressLanguage().value)
useSeoPage({ path: '/contact', jsonLd: seo => [companyPageLd(site, 'ContactPage', pageUrl, seo)] })

const channels = [
  { icon: 'chat', title: phrase('Sales & demos'), body: phrase('Questions about plans or a walkthrough for your team.'), email: 'hello@postingexpress.ai' },
  { icon: 'shield', title: phrase('Customer support'), body: phrase('Help with your account, billing or connected websites.'), email: 'support@postingexpress.ai' },
  { icon: 'link', title: phrase('Partnerships & press'), body: phrase('Agencies, platforms, media and integration partners.'), email: 'partners@postingexpress.ai' }
]

// Office addresses shown under "Office hours". A phone number only becomes a tap-to-call link when it starts with "+".
// The name, address and phone number are shown as written, in every language. One office for now: to show another
// (a branch), add a line here. The first one is the company's own, written in shared/utils/company.ts, where search
// engines are told the same name, address and phone number.
const offices = [
  { company: COMPANY.name, by: 'by Popcorn App Studio Limited', address: companyAddressLine(), phone: COMPANY.phone }
]

// Each choice is saved under a topic from shared/utils/supportTopics.ts, which decides the admin Inbox mailbox it lands in.
// The form remembers a choice by its English label, whatever language the list is shown in.
const topics: { label: string, id: SupportTopicId }[] = [
  { label: phrase('Sales question'), id: 'sales' },
  { label: phrase('Customer support'), id: 'support' },
  { label: phrase('Billing'), id: 'billing' },
  { label: phrase('Partnership'), id: 'partnership' },
  { label: phrase('Press'), id: 'partnership' },
  { label: phrase('Other'), id: 'other' }
]

// `company` is a hidden field a real person never fills in (the server drops anything that does).
const form = reactive({ name: '', email: '', website: '', topic: topics[0]!.label, message: '', company: '' })
const sending = ref(false)
const error = ref('')
const sent = ref<{ ticketNo: string, confirmed: boolean, name: string, email: string } | null>(null)

// Saves the message as a ticket, the same way the help bubble does, so it shows up in the admin Inbox.
async function submit() {
  if (sending.value) return
  error.value = ''
  if (form.message.trim().length < 5) { error.value = tx('Please tell us a little more about your question.'); return }
  sending.value = true
  try {
    // A ticket has no website box of its own, so the website goes at the end of the message.
    const website = form.website.trim()
    const res = await $fetch<{ ticketNo: string, confirmed: boolean }>('/api/support/tickets', {
      method: 'POST',
      body: {
        name: form.name,
        email: form.email,
        topic: topics.find(t => t.label === form.topic)?.id ?? 'other',
        message: website ? `${form.message.trim()}\n\nWebsite: ${website}` : form.message,
        company: form.company,
        page: '/contact'
      }
    })
    sent.value = { ...res, name: form.name.trim(), email: form.email.trim() }
  } catch (err) {
    error.value = apiErrorMessage(err)
  } finally {
    sending.value = false
  }
}
</script>

<template>
  <main>
    <section class="dots border-b border-border/70 px-4 py-16 sm:py-20">
      <div class="mx-auto max-w-3xl text-center">
        <span class="rounded-full bg-secondary px-3 py-1 text-xs font-bold text-primary">{{ tx('Contact') }}</span>
        <TextParts tag="h1" class="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl" :text="tx('We\'d love to {mark}')"><template #mark><span class="squiggle">{{ tx('hear from you') }}</span></template></TextParts>
        <p class="mt-4 text-base text-muted-foreground sm:text-lg">{{ tx('Real people, real replies — usually within one business day, in English, 中文, 日本語 or 한국어.') }}</p>
      </div>
    </section>

    <section class="px-4 py-14">
      <div class="mx-auto grid max-w-5xl gap-8 lg:grid-cols-12">
        <div class="space-y-4 lg:col-span-5">
          <div v-for="c in channels" :key="c.title" class="rounded-3xl border border-border bg-white p-6">
            <div class="flex items-center gap-3">
              <span class="grid h-10 w-10 place-items-center rounded-2xl bg-secondary text-primary"><AppIcon :name="c.icon" class="h-5 w-5" /></span>
              <h2 class="font-extrabold">{{ tx(c.title) }}</h2>
            </div>
            <p class="mt-3 text-sm text-muted-foreground">{{ tx(c.body) }}</p>
            <a :href="`mailto:${c.email}`" class="mt-2 inline-block text-sm font-bold text-primary hover:underline">{{ c.email }}</a>
          </div>
          <div class="rounded-3xl border border-border bg-cream/60 p-6 text-sm">
            <p class="font-extrabold">{{ tx('Office hours') }}</p>
            <p class="mt-1 text-muted-foreground">{{ tx('Monday – Friday, 9:00 – 18:00 (GMT+8)') }}</p>
            <div v-for="o in offices" :key="o.address" class="mt-4 border-t border-border/70 pt-4">
              <p><span class="font-extrabold">{{ o.company }}</span><template v-if="o.by">{{ ' ' }}<span class="font-normal">{{ o.by }}</span></template></p>
              <p class="mt-1 text-muted-foreground"><span class="font-bold">{{ tx('Address:') }}</span> {{ o.address }}</p>
              <p class="mt-1 text-muted-foreground">
                <span class="font-bold">{{ tx('T:') }}</span>
                <a v-if="o.phone.startsWith('+')" :href="`tel:${o.phone.replace(/\s/g, '')}`" class="hover:underline">{{ o.phone }}</a>
                <template v-else>{{ o.phone }}</template>
              </p>
            </div>
          </div>
        </div>

        <div class="rounded-3xl border border-border bg-white p-7 shadow-soft lg:col-span-7">
          <div v-if="sent" class="grid h-full place-items-center py-16 text-center">
            <div>
              <span class="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-100 text-emerald-700"><AppIcon name="check" class="h-7 w-7" /></span>
              <h2 class="mt-4 text-2xl font-extrabold">{{ tx('Thanks, {name}!', { name: sent.name }) }}</h2>
              <p class="mt-2 text-sm text-muted-foreground">{{ tx('We got your message and will reply to {email} within one business day.', { email: sent.email }) }}</p>
              <p class="mx-auto mt-4 w-fit rounded-2xl bg-secondary px-5 py-2.5 text-xs font-semibold text-muted-foreground">
                {{ tx('Your ticket number') }}
                <span class="block text-xl font-extrabold tracking-wide text-primary">{{ sent.ticketNo }}</span>
              </p>
              <p v-if="sent.confirmed" class="mt-3 text-sm text-muted-foreground">{{ tx('We also emailed you a confirmation.') }}</p>
              <p v-else class="mt-3 text-sm text-muted-foreground">{{ tx('Our confirmation email is delayed, so please keep your ticket number.') }}</p>
            </div>
          </div>
          <form v-else class="space-y-4" @submit.prevent="submit">
            <h2 class="text-xl font-extrabold">{{ tx('Send us a message') }}</h2>
            <div class="grid gap-4 sm:grid-cols-2">
              <label class="block">
                <span class="text-xs font-bold text-muted-foreground">{{ tx('Name *') }}</span>
                <input v-model="form.name" required type="text" maxlength="100" :placeholder="tx('Your name')" class="mt-1.5 h-11 w-full rounded-xl border border-border bg-cream/50 px-3.5 text-sm outline-none focus:border-primary" />
              </label>
              <label class="block">
                <span class="text-xs font-bold text-muted-foreground">{{ tx('Email *') }}</span>
                <input v-model="form.email" required type="email" placeholder="you@example.com" class="mt-1.5 h-11 w-full rounded-xl border border-border bg-cream/50 px-3.5 text-sm outline-none focus:border-primary" />
              </label>
            </div>
            <div class="grid gap-4 sm:grid-cols-2">
              <label class="block">
                <span class="text-xs font-bold text-muted-foreground">{{ tx('Website') }}</span>
                <input v-model="form.website" type="text" maxlength="150" placeholder="yourshop.com" class="mt-1.5 h-11 w-full rounded-xl border border-border bg-cream/50 px-3.5 text-sm outline-none focus:border-primary" />
              </label>
              <label class="block">
                <span class="text-xs font-bold text-muted-foreground">{{ tx('Topic') }}</span>
                <select v-model="form.topic" class="mt-1.5 h-11 w-full rounded-xl border border-border bg-cream/50 px-3 text-sm outline-none focus:border-primary">
                  <option v-for="t in topics" :key="t.label" :value="t.label">{{ tx(t.label) }}</option>
                </select>
              </label>
            </div>
            <label class="block">
              <span class="text-xs font-bold text-muted-foreground">{{ tx('Message *') }}</span>
              <textarea v-model="form.message" required rows="5" maxlength="2800" :placeholder="tx('How can we help?')" class="mt-1.5 w-full rounded-xl border border-border bg-cream/50 p-3.5 text-sm outline-none focus:border-primary" />
            </label>
            <!-- Hidden from people. Bots that fill every field give themselves away. -->
            <input v-model="form.company" type="text" name="contact_ref" tabindex="-1" autocomplete="off" aria-hidden="true" class="absolute -left-[9999px] h-0 w-0 opacity-0" />
            <p v-if="error" role="alert" class="rounded-xl bg-rose-50 px-3.5 py-2.5 text-sm font-semibold text-rose-700">{{ error }}</p>
            <button type="submit" :disabled="sending" class="inline-flex h-11 items-center gap-1.5 rounded-full bg-primary px-6 text-sm font-bold text-white shadow-pop transition hover:-translate-y-0.5 disabled:opacity-60">
              <span v-if="sending" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              {{ sending ? tx('Sending…') : tx('Send message') }} <AppIcon v-if="!sending" name="arrow" class="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </section>
  </main>
</template>
