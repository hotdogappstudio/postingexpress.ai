<script setup lang="ts">
definePageMeta({ layout: 'app', middleware: 'auth' })
useSeoMeta({ title: tx('Approvals — PostingExpress.ai'), robots: 'noindex' })

// Every post that waits for an OK, by campaign. A post that has something to look at is left out of "Approve all".
const { can } = useCan()
const mayApprove = computed(() => can('posts.approve'))
const { data, error: loadError, refresh } = await useFetch<PlannedPost[]>('/api/posts/waiting')
const { busy, error, notice, run } = usePostRun(refresh)

const groups = computed(() => {
  const list = new Map<string, { id: string; title: string; brand: string; posts: PlannedPost[]; clean: PlannedPost[] }>()
  for (const p of data.value ?? []) {
    const group = list.get(p.campaignId) ?? { id: p.campaignId, title: p.campaign, brand: p.brand, posts: [], clean: [] }
    group.posts.push(p)
    if (cleanPost(p.network, p.checks, p.doubt, !!p.picture)) group.clean.push(p)
    list.set(p.campaignId, group)
  }
  return [...list.values()]
})
</script>

<template>
  <div>
    <DashPageHeader hub="approvals" :description="tx('Nothing goes out without your OK. Read each post, then approve it.')" />

    <DashCard v-if="loadError || !data">
      <p role="alert" class="text-sm font-semibold text-rose-600">{{ tx('We could not load your posts. Please refresh the page.') }}</p>
    </DashCard>

    <div v-else class="space-y-6">
      <p v-if="!mayApprove" class="rounded-xl bg-muted/60 px-4 py-3 text-sm text-muted-foreground">{{ tx('You can read these posts. Ask the account owner if you need to approve them.') }}</p>
      <p v-if="notice" role="status" class="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{{ notice }}</p>
      <p v-if="error" role="alert" class="rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700 [overflow-wrap:anywhere]">{{ error }}</p>

      <DashCard v-if="!groups.length">
        <div class="rounded-2xl border border-dashed border-border p-6 text-center">
          <p class="text-sm font-bold">{{ tx('Nothing waits for your OK.') }}</p>
          <PageText tag="p" class="mt-1 text-sm text-muted-foreground" :text="tx('New posts come from your [campaigns](/app/campaigns). Approved posts are in the [calendar](/app/calendar).')" />
        </div>
      </DashCard>

      <DashCard v-for="g in groups" :key="g.id" :title="g.title" :subtitle="g.brand">
        <template v-if="mayApprove && g.clean.length > 1" #action>
          <button type="button" :disabled="!!busy" class="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-bold text-white disabled:opacity-60" @click="approveAll(run, g.clean, t => { error = t })"><AppIcon name="check" class="h-4 w-4" />{{ tx('Approve all {count}', { count: g.clean.length }) }}</button>
        </template>
        <p v-if="mayApprove && g.clean.length > 1 && g.clean.length < g.posts.length" class="mb-4 text-xs text-amber-800">{{ tx('Posts with something to check are left out: approve those one by one.') }}</p>
        <div class="grid gap-4 xl:grid-cols-2">
          <DashPlannedPost v-for="p in g.posts" :key="p.id" :post="p" :busy="busy" :run="run" bare />
        </div>
      </DashCard>
    </div>
  </div>
</template>
