<script setup lang="ts">
// The "connect my blog" form on the Integrations page: the boxes to fill in for one platform, and where to find
// what goes in them. The page shows it under the platform's card and refreshes itself on `connected`.
// Cafe24 is the odd one out: there is no key to paste. The form only asks for the shop's ID and then takes the person
// to Cafe24's own screen to approve our app; Cafe24 sends them back to this page (see server/api/connections/cafe24).
// `mall` is that shop ID when it is known already (the person came here from their Cafe24 admin).
const props = defineProps<{ platform: BlogPlatform; domain: string; mall?: string }>()
const emit = defineEmits<{ connected: [platform: BlogPlatform] }>()

const name = computed(() => BLOG_PLATFORM_NAMES[props.platform])
const form = reactive({
  // WordPress
  siteUrl: props.domain ? `https://${props.domain}` : '', username: '', appPassword: '',
  // Shopify
  store: '', clientId: '', clientSecret: '', blogId: '',
  // SHOPLINE
  token: '',
  // Wix
  apiKey: '', siteId: '',
  // Cafe24
  mall: props.mall ?? ''
})
/** Shopify only: the store's blogs, when it has several and one has to be chosen. */
const blogs = ref<{ id: string; title: string }[]>([])
// The list belongs to one store: a different address starts over.
watch(() => form.store, () => { blogs.value = []; form.blogId = '' })
const busy = ref(false)
const error = ref('')

function body(): Record<string, string | undefined> {
  if (props.platform === 'wordpress') return { siteUrl: form.siteUrl, username: form.username, appPassword: form.appPassword }
  if (props.platform === 'shopify') return { store: form.store, clientId: form.clientId, clientSecret: form.clientSecret, blogId: form.blogId || undefined }
  if (props.platform === 'shopline') return { token: form.token }
  return { apiKey: form.apiKey, siteId: form.siteId }
}

async function connect() {
  busy.value = true
  error.value = ''
  if (props.platform === 'cafe24') {
    const mall = cleanCafe24Mall(form.mall)
    if (!mall) {
      error.value = tx('Enter your Cafe24 shop ID, like yourshop (from yourshop.cafe24.com).')
      busy.value = false
      return
    }
    // A trip to Cafe24 and back, so the page is left. `busy` stays on until it is.
    await navigateTo(`/api/connections/cafe24/start?${new URLSearchParams({ domain: props.domain, mall })}`, { external: true })
    return
  }
  try {
    const res = await $fetch<{ connection: BlogConnection | null; blogs?: { id: string; title: string }[] }>(`/api/connections/${props.platform}`, { method: 'POST', body: { domain: props.domain, ...body() } })
    if (res.connection) {
      form.appPassword = form.clientSecret = form.token = form.apiKey = ''
      emit('connected', props.platform)
    } else if (res.blogs?.length) {
      blogs.value = res.blogs
      form.blogId = res.blogs[0]!.id
    }
  } catch (err) {
    error.value = apiErrorMessage(err)
  } finally {
    busy.value = false
  }
}

const field = 'mt-1.5 h-10 w-full rounded-xl border border-border bg-white px-3 text-sm outline-none focus:border-primary'
const label = 'text-xs font-bold text-muted-foreground'
</script>

<template>
  <form class="mt-4 grid gap-6 rounded-2xl border border-border bg-cream/40 p-5 lg:grid-cols-2" novalidate @submit.prevent="connect">
    <div class="space-y-3">
      <p class="text-sm font-extrabold">{{ tx('Connect {platform}', { platform: name }) }}</p>
      <p v-if="error" role="alert" class="rounded-xl bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-600">{{ error }}</p>

      <template v-if="platform === 'wordpress'">
        <label class="block">
          <span :class="label">{{ tx('Blog address') }}</span>
          <input v-model="form.siteUrl" type="url" placeholder="https://yourshop.com" autocomplete="url" :class="field">
        </label>
        <label class="block">
          <span :class="label">{{ tx('WordPress username') }}</span>
          <input v-model="form.username" type="text" autocomplete="username" :class="field">
        </label>
        <label class="block">
          <span :class="label">{{ tx('Application password') }}</span>
          <input v-model="form.appPassword" type="password" placeholder="xxxx xxxx xxxx xxxx xxxx xxxx" autocomplete="new-password" :class="[field, 'font-mono']">
        </label>
      </template>

      <template v-else-if="platform === 'shopify'">
        <label class="block">
          <span :class="label">{{ tx('Store address') }}</span>
          <input v-model="form.store" type="text" placeholder="yourshop.myshopify.com" autocomplete="off" :class="field">
        </label>
        <label class="block">
          <span :class="label">{{ tx('Client ID') }}</span>
          <input v-model="form.clientId" type="text" autocomplete="off" :class="[field, 'font-mono']">
        </label>
        <label class="block">
          <span :class="label">{{ tx('Client secret') }}</span>
          <input v-model="form.clientSecret" type="password" autocomplete="new-password" :class="[field, 'font-mono']">
        </label>
        <label v-if="blogs.length" class="block">
          <span :class="label">{{ tx('Your store has {count} blogs. Which one should articles go in?', { count: blogs.length }) }}</span>
          <select v-model="form.blogId" :class="field">
            <option v-for="b in blogs" :key="b.id" :value="b.id">{{ b.title }}</option>
          </select>
        </label>
      </template>

      <template v-else-if="platform === 'shopline'">
        <label class="block">
          <span :class="label">{{ tx('Access token') }}</span>
          <input v-model="form.token" type="password" autocomplete="new-password" :class="[field, 'font-mono']">
        </label>
      </template>

      <template v-else-if="platform === 'cafe24'">
        <label class="block">
          <span :class="label">{{ tx('Cafe24 shop ID') }}</span>
          <input v-model="form.mall" type="text" placeholder="yourshop" autocomplete="off" autocapitalize="none" spellcheck="false" :class="field">
        </label>
      </template>

      <template v-else>
        <label class="block">
          <span :class="label">{{ tx('API key') }}</span>
          <input v-model="form.apiKey" type="password" autocomplete="new-password" :class="[field, 'font-mono']">
        </label>
        <label class="block">
          <span :class="label">{{ tx('Site ID') }}</span>
          <input v-model="form.siteId" type="text" placeholder="1a2b3c4d-1234-1234-1234-1a2b3c4d5e6f" autocomplete="off" :class="[field, 'font-mono']">
        </label>
      </template>

      <button type="submit" :disabled="busy" class="inline-flex h-10 items-center gap-1.5 rounded-full bg-primary px-5 text-sm font-bold text-white shadow-pop hover:brightness-110 disabled:opacity-60">
        <span v-if="busy" class="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />{{ platform === 'cafe24' ? (busy ? tx('Opening Cafe24…') : tx('Continue to Cafe24')) : busy ? tx('Checking…') : blogs.length ? tx('Use this blog') : tx('Connect {platform}', { platform: name }) }}
      </button>
    </div>

    <div class="text-sm">
      <template v-if="platform === 'wordpress'">
        <p class="font-extrabold">{{ tx('Where to find the application password') }}</p>
        <ol class="mt-2 list-decimal space-y-1.5 pl-5 text-muted-foreground">
          <li>{{ tx('Log in to your WordPress admin.') }}</li>
          <PageText tag="li" bold="" :text="tx('Go to **Users → Profile** (or **Users → Edit** for the user who should publish).')" />
          <PageText tag="li" bold="" :text="tx('Scroll to **Application Passwords**, type the name **PostingExpress**, and press **Add New Application Password**.')" />
          <li>{{ tx('Copy the password WordPress shows and paste it here.') }}</li>
        </ol>
        <!-- WooCommerce has API keys of its own (ck_…, cs_…). They cannot publish a post, so the owner is told which one to use. -->
        <p class="mt-3 text-xs font-semibold text-muted-foreground">{{ tx('Have a WooCommerce store? Connect it here the same way. Use a WordPress application password, not a WooCommerce API key.') }}</p>
        <p class="mt-3 text-xs text-muted-foreground">{{ tx('This is not your login password. It can only post through WordPress\'s own interface, and you can revoke it anytime in the same place. The user needs to be allowed to publish posts (Author, Editor or Administrator). We store it encrypted.') }}</p>
      </template>

      <template v-else-if="platform === 'shopify'">
        <p class="font-extrabold">{{ tx('Where to find the client ID and secret') }}</p>
        <ol class="mt-2 list-decimal space-y-1.5 pl-5 text-muted-foreground">
          <TextParts tag="li" :text="tx('Open the {link} with the account that owns your store.')"><template #link><a href="https://dev.shopify.com/dashboard" target="_blank" rel="noopener noreferrer" class="font-bold text-primary hover:underline">Shopify Dev Dashboard</a></template></TextParts>
          <PageText tag="li" bold="" :text="tx('Create an app and name it **PostingExpress**.')" />
          <PageText tag="li" bold="" :text="tx('In the app\'s access settings, add the permission **write_content**, then release the version.')" />
          <li>{{ tx('Install the app on your store.') }}</li>
          <PageText tag="li" bold="" :text="tx('Open the app\'s **Settings** and copy the **Client ID** and **Client secret** here.')" />
        </ol>
        <PageText tag="p" class="mt-3 text-xs text-muted-foreground" bold="" :text="tx('The store address is the one ending in **.myshopify.com**, not your own domain. With this permission the app can only manage your store\'s content (blog posts, pages, comments and redirects), not orders, customers or products. You can uninstall it in Shopify anytime. We store the secret encrypted.')" />
      </template>

      <template v-else-if="platform === 'shopline'">
        <p class="font-extrabold">{{ tx('Where to find the access token') }}</p>
        <ol class="mt-2 list-decimal space-y-1.5 pl-5 text-muted-foreground">
          <PageText tag="li" bold="" :text="tx('Ask your SHOPLINE contact to switch on **Open API** for your shop. This is needed once.')" />
          <PageText tag="li" bold="" :text="tx('In SHOPLINE Admin, go to **Settings → Staff Settings** and add a staff member for PostingExpress.')" />
          <PageText tag="li" bold="" :text="tx('Open that staff member, go to the **API Auth** tab and tick the blog permissions.')" />
          <PageText tag="li" bold="" :text="tx('Press **Generate**, copy the token and paste it here.')" />
        </ol>
        <PageText tag="p" class="mt-3 text-xs text-muted-foreground" bold="" :text="tx('This is for shops managed at **admin.shoplineapp.com**. The token can only do what you ticked, and you can delete it anytime in the same place. The article\'s picture is placed at the top of the post. We store the token encrypted.')" />
      </template>

      <template v-else-if="platform === 'cafe24'">
        <p class="font-extrabold">{{ tx('How connecting Cafe24 works') }}</p>
        <ol class="mt-2 list-decimal space-y-1.5 pl-5 text-muted-foreground">
          <PageText tag="li" bold="" :text="tx('Type your **shop ID**: the first part of your shop\'s Cafe24 address, **yourshop**.cafe24.com.')" />
          <PageText tag="li" bold="" :text="tx('Press **Continue to Cafe24**. Cafe24 asks you to log in to your shop\'s admin and approve PostingExpress.')" />
          <li>{{ tx('Cafe24 brings you back here. Choose the board your articles go in, for example your news or magazine board.') }}</li>
        </ol>
        <p class="mt-3 text-xs text-muted-foreground">{{ tx('There is no key to paste. PostingExpress can only read your shop\'s basic details and read and write its boards. It cannot see your orders, customers or products. A board post has no cover picture, so the article\'s picture is placed at the top of the post. You can remove the app in your Cafe24 admin anytime. We store Cafe24\'s keys encrypted.') }}</p>
      </template>

      <template v-else>
        <p class="font-extrabold">{{ tx('Where to find the API key and site ID') }}</p>
        <ol class="mt-2 list-decimal space-y-1.5 pl-5 text-muted-foreground">
          <TextParts tag="li" :text="tx('Open the {link} in your Wix account. Only the account owner can.')"><template #link><a href="https://manage.wix.com/account/api-keys" target="_blank" rel="noopener noreferrer" class="font-bold text-primary hover:underline">{{ tx('API Keys Manager') }}</a></template></TextParts>
          <PageText tag="li" bold="" :text="tx('Generate a key named **PostingExpress** and give it permission for your site\'s **blog** and **media**.')" />
          <li>{{ tx('Copy the key and paste it here. Wix shows it only once.') }}</li>
          <PageText tag="li" bold="" :text="tx('Open your site\'s dashboard. The **site ID** is the long code in the address, right after **/dashboard/**.')" />
        </ol>
        <p class="mt-3 text-xs text-muted-foreground">{{ tx('Articles are published as the author of your latest blog post, so write one post in Wix first if the blog is empty. You can delete the key anytime in the same place. We store it encrypted.') }}</p>
      </template>
    </div>
  </form>
</template>
