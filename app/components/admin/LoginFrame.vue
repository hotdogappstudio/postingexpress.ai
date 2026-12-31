<script setup lang="ts">
// The frame of the staff login pages (/admin-login). Dark, like the admin sidebar, so it is never mistaken for the
// customer login page.
defineProps<{ title: string; text?: string; icon?: string }>()
</script>

<template>
  <main class="flex min-h-screen flex-col items-center justify-center bg-zinc-900 px-4 py-12 font-sans antialiased">
    <div class="w-full max-w-md">
      <div class="flex items-center justify-center gap-2 text-white">
        <LogoWord plain short class="text-2xl" />
        <span class="rounded-md bg-amber-300 px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-zinc-900">Admin</span>
      </div>

      <div class="mt-8 rounded-3xl bg-white p-6 shadow-pop sm:p-8">
        <div class="text-center">
          <span class="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-zinc-100 text-zinc-900"><AppIcon :name="icon ?? 'lock'" class="h-5 w-5" /></span>
          <h1 class="mt-3 text-2xl font-extrabold tracking-tight text-zinc-900">{{ title }}</h1>
          <p v-if="text" class="mt-1.5 text-sm text-muted-foreground">{{ text }}</p>
        </div>
        <slot />
      </div>

      <p class="mt-6 text-center text-xs leading-relaxed text-zinc-400">
        <slot name="below">
          For PostingExpress.ai staff only. Customers log in at
          <a href="/login" class="font-bold text-zinc-200 underline-offset-2 hover:underline">postingexpress.ai/login</a>.
        </slot>
      </p>
    </div>
  </main>
</template>
