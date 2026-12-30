<script setup lang="ts">
// Where the business is and where it serves customers. Asked once, in the same form as the website's address
// (WebsiteForm.vue). A scan only shows these boxes for a website that was never asked, or when the owner wants to
// change the answer (ScanSurvey.vue). The country is chosen from a list, never guessed: the Google keyword data is
// fetched for that country, and the AI questions are written for the place customers are served.
const country = defineModel<string>('country', { default: '' })
const city = defineModel<string>('city', { default: '' })
const serviceArea = defineModel<string>('serviceArea', { default: '' })
defineProps<{ invalid?: boolean; disabled?: boolean }>()

const box = 'h-11 w-full rounded-xl border border-border bg-cream/50 px-3.5 text-sm outline-none focus:border-primary disabled:opacity-60'
</script>

<template>
  <div class="space-y-5">
    <fieldset>
      <legend class="text-sm font-extrabold">{{ tx('Where is your company or store located?') }}</legend>
      <p class="mt-0.5 text-xs text-muted-foreground">{{ tx(COUNTRY_REMARK) }}</p>
      <CountrySelect v-model="country" class="mt-2.5" :label="tx('The country your company or store is in')" :invalid="invalid && !country" :disabled="disabled" />
      <label class="mt-2.5 block">
        <span class="text-xs font-bold text-muted-foreground">{{ tx('City or area (optional)') }}</span>
        <input v-model="city" type="text" maxlength="120" :placeholder="tx('e.g. Mong Kok')" autocomplete="address-level2" :disabled="disabled" class="mt-1.5" :class="box">
      </label>
    </fieldset>

    <fieldset>
      <legend class="text-sm font-extrabold">{{ tx('Where do you serve customers?') }} <span class="ml-1 rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold text-muted-foreground">{{ tx('Optional') }}</span></legend>
      <p class="mt-0.5 text-xs text-muted-foreground">
        {{ tx('The countries or cities you sell or deliver to. We ask the AI assistants as a customer there would, for example "best stroller to buy in Hong Kong".') }}
        {{ tx('Leave it blank if it is the same place as above.') }}
      </p>
      <input v-model="serviceArea" type="text" maxlength="300" :placeholder="tx('e.g. Hong Kong & Macau')" :aria-label="tx('Where you serve customers')" :disabled="disabled" class="mt-2.5" :class="box">
    </fieldset>
  </div>
</template>
