<script setup lang="ts">
import { ARTICLE_INTERVAL, scheduleFormError, WEEKDAY_NAMES } from '#shared/utils/articleShare'

// The three ways a website's articles can be put on the calendar: on set days of the week, every few days, or one a
// day. Shown in the step behind "Plan my month" and in the one behind "Add to calendar" in the keyword picker.
// The form keeps what is ticked and typed for each choice; formSchedule() turns it into the schedule, or null while
// it is not complete, and this component shows what is missing.
const form = defineModel<ScheduleForm>({ required: true })
defineProps<{ disabled?: boolean }>()

const choices: { type: ArticleSchedule['type']; title: string; hint: string }[] = [
  { type: 'weekdays', title: phrase('On set days of the week'), hint: phrase('For example every Monday, Wednesday and Friday.') },
  { type: 'interval', title: phrase('Every few days'), hint: phrase('Starting today, or that many days after this website\'s latest article.') },
  { type: 'daily', title: phrase('One a day, starting today'), hint: phrase('Then drag each one to the day you want on the calendar.') }
]
// The short names on the day buttons, in the order of WEEKDAY_NAMES. Written out, because other languages do not
// shorten a day's name by cutting it after three letters.
const shortDays = [phrase('Mon'), phrase('Tue'), phrase('Wed'), phrase('Thu'), phrase('Fri'), phrase('Sat'), phrase('Sun')]
const error = computed(() => scheduleFormError(form.value, tx))
// An emptied box gives '' and not a number: it is kept as typed, and is then simply not a schedule yet.
const every = computed({
  get: () => form.value.every,
  set: (v: number | string) => { form.value = { ...form.value, every: v as number } }
})

function toggleDay(d: number) {
  const days = form.value.days
  form.value = { ...form.value, days: days.includes(d) ? days.filter(x => x !== d) : [...days, d] }
}
</script>

<template>
  <div>
    <ul class="space-y-2" role="radiogroup" :aria-label="tx('Schedule')">
      <li v-for="c in choices" :key="c.type" class="rounded-2xl border-2 transition" :class="form.type === c.type ? 'border-primary bg-secondary/50' : 'border-border hover:border-primary/40'">
        <button type="button" role="radio" :aria-checked="form.type === c.type" :disabled="disabled" class="flex w-full items-start gap-3 px-4 py-3 text-left" @click="form = { ...form, type: c.type }">
          <span class="mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border-2" :class="form.type === c.type ? 'border-primary' : 'border-zinc-300'"><span v-if="form.type === c.type" class="h-2 w-2 rounded-full bg-primary" /></span>
          <span>
            <b class="block text-sm">{{ tx(c.title) }}</b>
            <span class="text-xs text-muted-foreground">{{ tx(c.hint) }}</span>
          </span>
        </button>
        <div v-if="form.type === c.type && c.type === 'weekdays'" class="flex flex-wrap gap-1.5 px-4 pb-3 pl-11" role="group" :aria-label="tx('Days of the week')">
          <button
            v-for="(name, i) in WEEKDAY_NAMES" :key="name" type="button" :aria-pressed="form.days.includes(i + 1)" :aria-label="tx(name)" :disabled="disabled"
            class="h-8 rounded-full border px-3 text-xs font-bold transition" :class="form.days.includes(i + 1) ? 'border-primary bg-primary text-white' : 'border-border bg-white hover:border-primary/50'"
            @click="toggleDay(i + 1)"
          >{{ tx(shortDays[i]!) }}</button>
        </div>
        <label v-if="form.type === c.type && c.type === 'interval'" class="flex items-center gap-2 px-4 pb-3 pl-11 text-sm">
          <!-- One sentence with the box in the middle, so each language can put the number where it belongs. -->
          <TextParts :text="tx('Every {number} days')">
            <template #number>
              <input
                v-model.number="every" type="number" inputmode="numeric" :min="ARTICLE_INTERVAL.min" :max="ARTICLE_INTERVAL.max" step="1" :disabled="disabled"
                class="h-9 w-20 rounded-xl border border-border bg-white px-3 text-sm font-bold outline-none focus:border-primary" :class="error && 'border-rose-400'"
              >
            </template>
          </TextParts>
        </label>
      </li>
    </ul>
    <p v-if="error" role="alert" class="mt-2 text-xs font-semibold text-rose-600">{{ error }}</p>
  </div>
</template>
