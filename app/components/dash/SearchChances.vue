<script setup lang="ts">
/**
 * "Your best chances on Google", on the Google Search tab: the search words Google already shows the website for,
 * at position 5 to 30, each with the page Google shows (see shared/utils/searchChances.ts).
 *
 * "Keyword ideas" below it is advice written by the scan. This card is fact: every row is Google's own, read from the
 * owner's Search Console when the page opens. No AI reads it and nothing is saved, which the privacy policy promises.
 *
 * Released on 28 December 2026, so it carries the "Beta" label (see .cursor/rules/beta-before-new.mdc).
 */
const { state, chances, message } = useSearchChances()

/** The page as the owner knows it: "/learn/what-is-seo", with letters of other alphabets readable. */
const pathOf = (address: string) => {
  try {
    const { pathname } = new URL(address)
    try { return decodeURI(pathname) || '/' } catch { return pathname || '/' }
  } catch {
    return address
  }
}
const isWebAddress = (address: string) => /^https?:\/\//i.test(address)
const num = (n: number) => n.toLocaleString(uiTag())
</script>

<template>
  <DashCard id="chances" :title="tx('Your best chances on Google')" :subtitle="tx('Search words Google already shows your website for, at position 5 to 30, most often shown first. Making the page beside each one better is often the quickest way to more visits. From your Google Search Console, last 28 days.')">
    <template #badge><span class="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">{{ tx('Beta') }}</span></template>

    <p v-if="state === 'loading'" class="text-sm text-muted-foreground">{{ tx('Checking…') }}</p>

    <div v-else-if="chances.length" class="-mx-5 overflow-x-auto sm:-mx-6">
      <table class="w-full min-w-[560px] text-sm">
        <thead class="text-left text-xs font-bold text-muted-foreground">
          <tr class="border-b border-border"><th class="px-5 py-2 sm:px-6">{{ tx('Search') }}</th><th class="px-3 py-2">{{ tx('Position') }}</th><th class="px-3 py-2 text-right">{{ tx('Shown') }}</th><th class="px-3 py-2 text-right">{{ tx('Visits') }}</th><th class="px-5 py-2 sm:px-6">{{ tx('Page') }}</th></tr>
        </thead>
        <tbody>
          <tr v-for="c in chances" :key="c.query" class="border-b border-border/60 last:border-0">
            <td class="px-5 py-3 font-semibold sm:px-6">{{ c.query }}</td>
            <td class="px-3 py-3"><span class="inline-grid h-7 min-w-7 place-items-center rounded-lg px-1.5 text-xs font-extrabold" :class="c.position <= 10 ? 'bg-emerald-100 text-emerald-700' : 'bg-muted'">{{ num(c.position) }}</span></td>
            <td class="px-3 py-3 text-right font-extrabold">{{ num(c.impressions) }}</td>
            <td class="px-3 py-3 text-right text-muted-foreground">{{ num(c.clicks) }}</td>
            <td class="max-w-xs truncate px-5 py-3 text-xs text-muted-foreground sm:px-6">
              <a v-if="isWebAddress(c.page)" :href="c.page" target="_blank" rel="noopener noreferrer" class="hover:text-primary hover:underline" :title="c.page">{{ pathOf(c.page) }}</a>
              <template v-else>{{ pathOf(c.page) }}</template>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <p v-else-if="state === 'ok'" class="text-sm text-muted-foreground">{{ tx('No search word is shown often enough at position 5 to 30 yet. This list fills up as Google shows your website more.') }}</p>

    <!-- The website is not in this Google account's Search Console, or Google could not be read: the server says which, in the reader's language. -->
    <p v-else-if="(state === 'no-property' || state === 'error') && message" class="text-sm text-muted-foreground">{{ message }}</p>

    <p v-else class="text-sm text-muted-foreground">
      {{ tx('Connect Google Search Console to see the search words where you are closest to the top of Google.') }}
      <NuxtLink to="/app/apps" class="font-bold text-primary hover:underline">{{ tx('Connect Search Console') }}</NuxtLink>
    </p>
  </DashCard>
</template>
