<script setup lang="ts">
/**
 * "Foundation first" drawing for the How it Works page: Scan and fix is the foundation under the ground, the
 * articles Autopilot keeps publishing are the house built on top of it.
 *
 * The drawing has no words in it (only the numbers 1 and 2): every label is page text, so it is translated and wraps
 * in any language. The top floor of the house drops into place every few seconds; visitors who prefer less motion
 * see the finished house standing still.
 */
const foundation = {
  title: phrase('Scan and fix: the foundation'),
  body: phrase('You are repairing the structure of your site. Customers hardly notice it, but everything else stands on it.'),
  bullets: [
    phrase('See how you stand on Google and how often AI mentions you'),
    phrase('Check the number of backlinks and internal links'),
    phrase('Give each page one clear main heading (H1)'),
    phrase('Give your photos a descriptive file name and description'),
    phrase('Make your pages load faster')
  ]
}

const house = {
  title: phrase('AI content Autopilot: the house'),
  body: phrase('This is the part people see: what customers read, and what Google and AI can recommend.'),
  bullets: [
    phrase('Good articles published steadily, week after week'),
    phrase('About your products, your services and what your customers ask'),
    phrase('Written and posted to your blog for you by Autopilot')
  ]
}

// The blocks of the foundation in the drawing, two to a row: examples of the fixes, which stand on the scan. The last
// one says these three are not the whole list.
const fixes = [
  { icon: 'h1', label: phrase('Main heading (H1)') },
  { icon: 'image', label: phrase('Photo names') },
  { icon: 'bolt', label: phrase('Faster pages') },
  { icon: 'plus', label: phrase('Many more…') }
]

// The article floors of the house, from the lower one up. The top one is the floor that drops into place.
const floors = [
  { y: 142, thumb: '#a7f3d0', ink: '#10b981', top: false },
  { y: 94, thumb: '#fde68a', ink: '#f59e0b', top: true }
]
</script>

<template>
  <div>
    <div class="grid gap-y-4 lg:grid-cols-2 lg:gap-x-8 lg:gap-y-0">
      <!-- The drawing: sky and house in the first row, ground and foundation in the second (the rows of the text beside it). -->
      <div
        class="overflow-hidden rounded-3xl border border-border shadow-soft lg:row-span-2 lg:grid lg:grid-rows-subgrid"
        role="img"
        :aria-label="tx('A house standing on a foundation. Under the ground: scan and fix. Above the ground: articles, added floor by floor.')"
      >
        <div class="relative flex items-end justify-center bg-gradient-to-b from-sky-200 to-sky-50 px-4 pt-14">
          <div class="absolute left-4 top-4 flex items-center gap-2">
            <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary text-sm font-extrabold text-white">2</span>
            <span class="rounded-full bg-white/85 px-2.5 py-1 text-[11px] font-bold text-foreground">{{ tx('Above the ground') }}</span>
          </div>

          <!-- The house stands left of the middle: the room on its right is for the bracket and what the house stands for. -->
          <div class="relative w-full max-w-[400px]">
            <svg viewBox="0 18 400 232" class="block w-full" aria-hidden="true">
              <!-- Sky -->
              <circle cx="346" cy="44" r="20" fill="#fbbf24" />
              <g fill="#fff">
                <rect x="2" y="46" width="60" height="22" rx="11" />
                <rect x="15" y="32" width="34" height="26" rx="13" />
              </g>

              <!-- Garden -->
              <circle cx="12" cy="242" r="13" fill="#10b981" />
              <circle cx="30" cy="238" r="17" fill="#34d399" />
              <rect x="357" y="224" width="6" height="26" fill="#a16207" />
              <circle cx="360" cy="212" r="17" fill="#10b981" />
              <circle cx="354" cy="206" r="6" fill="#34d399" />

              <g transform="translate(-40 0)">
                <!-- Where the next floor goes (seen while the top floor is on its way down) -->
                <rect x="91" y="95" width="218" height="46" rx="3" fill="#fff" fill-opacity=".35" class="stroke-primary" stroke-width="2" stroke-dasharray="6 5" stroke-opacity=".55" />

                <!-- Ground floor: the shop -->
                <rect x="90" y="190" width="220" height="60" fill="#ddd6fe" />
                <rect x="112" y="208" width="30" height="46" rx="4" class="fill-primary" />
                <circle cx="135" cy="231" r="2.2" fill="#fde68a" />
                <rect x="160" y="208" width="128" height="28" rx="5" fill="#bae6fd" />
                <rect x="201" y="208" width="3" height="28" fill="#fff" />
                <rect x="244" y="208" width="3" height="28" fill="#fff" />
                <rect x="84" y="186" width="232" height="12" rx="3" fill="#fbbf24" />
                <g fill="#fff8e1">
                  <rect x="109.8" y="186" width="25.8" height="12" />
                  <rect x="161.3" y="186" width="25.8" height="12" />
                  <rect x="212.9" y="186" width="25.8" height="12" />
                  <rect x="264.4" y="186" width="25.8" height="12" />
                </g>

                <!-- Article floors: each one is an article (picture, title, two lines, published tick) -->
                <g v-for="f in floors" :key="f.y" :class="f.top ? 'fh-cap' : ''">
                  <g :transform="`translate(0 ${f.y})`">
                    <rect x="90" y="0" width="220" height="48" fill="#fff" />
                    <rect x="86" y="-1.5" width="228" height="4" rx="2" fill="#c4b5fd" />
                    <rect x="104" y="11" width="28" height="28" rx="6" :fill="f.thumb" />
                    <path d="M108 35l7-10 5 6 3-3 6 7z" :fill="f.ink" />
                    <circle cx="125" cy="18" r="2.5" :fill="f.ink" />
                    <rect x="142" y="13" width="92" height="7" rx="3.5" fill="#3b3558" />
                    <rect x="142" y="26" width="120" height="5" rx="2.5" fill="#d9d5ea" />
                    <rect x="142" y="36" width="84" height="5" rx="2.5" fill="#d9d5ea" />
                    <circle cx="288" cy="25" r="10" fill="#10b981" />
                    <path d="M283.2 25.2l3.4 3.4 6.4-7" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
                  </g>
                  <!-- The roof comes down with the top floor -->
                  <template v-if="f.top">
                    <rect x="258" y="46" width="18" height="40" rx="2" fill="#c4b5fd" />
                    <path d="M76 94 200 38l124 56z" class="fill-primary stroke-primary" stroke-width="8" stroke-linejoin="round" />
                    <circle cx="200" cy="72" r="9" fill="#fde68a" />
                  </template>
                </g>
              </g>

              <!-- The bracket beside the house, from the roof to the ground, with a tick that points at its label -->
              <path d="M292 38h3a4 4 0 0 1 4 4v202a4 4 0 0 1-4 4h-3M299 143h7" fill="none" class="stroke-primary" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
            <!-- What the house stands for, at the bracket's tick. It may reach a little into the edge of the card. -->
            <div class="absolute -right-2.5 left-[77.5%] top-[54%] -translate-y-1/2">
              <span class="inline-block max-w-full rounded-[8px] bg-primary px-1.5 py-1 text-[10px] font-extrabold leading-tight text-white shadow-soft sm:text-[11px]">{{ tx('Good quality content') }}</span>
            </div>
          </div>
        </div>

        <div class="fh-earth relative flex flex-col">
          <div class="h-3 shrink-0 bg-emerald-500" />
          <div class="px-4 pb-16">
            <!-- Under the house, so as far left of the middle as the house is -->
            <div class="mx-auto w-full max-w-[400px]">
              <div class="ml-[1%] w-[78%]">
                <ul class="grid grid-cols-2 gap-1.5">
                  <li v-for="(f, i) in fixes" :key="f.label" class="flex flex-col items-center gap-1.5 break-words border border-stone-300 bg-stone-100 px-1.5 py-3 text-center text-[11px] font-bold leading-tight text-stone-800" :class="i < 2 ? 'rounded-b-[8px] rounded-t-[3px]' : 'rounded-[8px]'">
                    <span v-if="f.icon === 'h1'" class="grid h-4 place-items-center text-xs font-extrabold leading-none text-primary">H1</span>
                    <AppIcon v-else :name="f.icon" class="h-4 w-4 shrink-0 text-primary" />
                    <span class="max-w-full">{{ tx(f.label) }}</span>
                  </li>
                </ul>
                <p class="mt-1.5 flex items-center justify-center gap-2 rounded-[8px] border border-stone-400/70 bg-stone-200 px-3 py-4 text-center text-xs font-bold leading-tight text-stone-800">
                  <AppIcon name="search" class="h-4 w-4 shrink-0 text-primary" />
                  <span>{{ tx('Scan: where you stand today') }}</span>
                </p>
              </div>
            </div>
          </div>
          <!-- Two stones in the soil -->
          <span class="absolute bottom-5 right-6 h-4 w-8 rounded-full bg-[#bd9468]" />
          <span class="absolute bottom-10 right-16 h-2.5 w-4 rounded-full bg-[#c49c70]" />
          <div class="absolute bottom-4 left-4 flex items-center gap-2">
            <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary text-sm font-extrabold text-white">1</span>
            <span class="rounded-full bg-white/85 px-2.5 py-1 text-[11px] font-bold text-foreground">{{ tx('Under the ground') }}</span>
          </div>
        </div>
      </div>

      <!-- 1: the foundation. Under the drawing on a phone, beside its lower half on a wide screen. -->
      <div class="flex flex-col justify-center rounded-3xl border border-border bg-white p-5 shadow-soft sm:p-6 lg:col-start-2 lg:row-start-2 lg:mt-2">
        <div class="flex items-center gap-3">
          <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary text-sm font-extrabold text-white">1</span>
          <h3 class="text-lg font-extrabold">{{ tx(foundation.title) }}</h3>
        </div>
        <p class="mt-3 text-sm leading-relaxed text-muted-foreground">{{ tx(foundation.body) }}</p>
        <ul class="mt-4 space-y-2.5 text-sm font-semibold">
          <li v-for="b in foundation.bullets" :key="b" class="flex items-start gap-2.5">
            <AppIcon name="check" class="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <span>{{ tx(b) }}</span>
          </li>
        </ul>
      </div>

      <!-- 2: the house. Beside the upper half of the drawing on a wide screen. -->
      <div class="flex flex-col justify-center rounded-3xl border border-border bg-white p-5 shadow-soft sm:p-6 lg:col-start-2 lg:row-start-1 lg:mb-2">
        <div class="flex items-center gap-3">
          <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary text-sm font-extrabold text-white">2</span>
          <h3 class="text-lg font-extrabold">{{ tx(house.title) }}</h3>
        </div>
        <p class="mt-3 text-sm leading-relaxed text-muted-foreground">{{ tx(house.body) }}</p>
        <ul class="mt-4 space-y-2.5 text-sm font-semibold">
          <li v-for="b in house.bullets" :key="b" class="flex items-start gap-2.5">
            <AppIcon name="check" class="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <span>{{ tx(b) }}</span>
          </li>
        </ul>
      </div>
    </div>

    <p class="mt-6 flex items-start gap-3 rounded-2xl border border-primary/20 bg-secondary px-5 py-4 text-sm font-bold leading-relaxed sm:items-center sm:text-base">
      <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-primary">
        <AppIcon name="home" class="h-5 w-5" />
      </span>
      <span>{{ tx('Stopping after the scan is like pouring a foundation and never building the house.') }}</span>
    </p>
  </div>
</template>

<style scoped>
/* Soil, with a few stones in it. */
.fh-earth {
  background-color: #d4ae84;
  background-image:
    radial-gradient(rgba(120, 72, 30, .24) 1.5px, transparent 1.7px),
    radial-gradient(rgba(120, 72, 30, .14) 2.6px, transparent 2.8px);
  background-size: 34px 30px, 58px 46px;
  background-position: 6px 12px, 24px 30px;
}

/* The top floor and the roof come down, stay, then make room for the next one. */
.fh-cap { animation: fh-drop 7s ease-in-out infinite; }
@keyframes fh-drop {
  0% { opacity: 0; transform: translateY(-16px); }
  12%, 90% { opacity: 1; transform: translateY(0); }
  100% { opacity: 0; transform: translateY(0); }
}
@media (prefers-reduced-motion: reduce) {
  .fh-cap { animation: none; }
}
</style>
