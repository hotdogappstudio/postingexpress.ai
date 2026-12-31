import type { H3Event } from 'h3'
import type { Workspace } from '../utils/workspace'
import { ARTICLE_BUCKET } from './articles.service'
import { siteByDomain } from './sites.service'

/**
 * Embed publishing: a website's articles can be switched "on" for its public embed. They then appear in an RSS feed, a JSON feed
 * and a small script that shows them on any web page. Everything is read-only and addressed by the website's secret embed token,
 * which the owner can change at any time (the old links then stop working).
 */

export interface EmbedArticle {
  title: string
  slug: string
  description: string
  html: string
  imageUrl: string | null
  imageAlt: string
  publishedAt: string
  updatedAt: string
}

const baseUrl = (event: H3Event) => (useRuntimeConfig().siteUrl || getRequestURL(event, { xForwardedHost: true, xForwardedProto: true }).origin).replace(/\/$/, '')

export function embedLinks(event: H3Event, token: string): EmbedInfo {
  const base = baseUrl(event)
  const scriptUrl = `${base}/embed/${token}/widget.js`
  return {
    token, feedUrl: `${base}/embed/${token}/feed.xml`, jsonUrl: `${base}/embed/${token}/articles.json`, scriptUrl,
    snippet: `<div id="postingexpress-articles"></div>\n<script async src="${scriptUrl}" data-target="postingexpress-articles"></script>`
  }
}

export async function getEmbedInfo(event: H3Event, ws: Workspace, domain: string): Promise<EmbedInfo & { count: number }> {
  const site = await siteByDomain(event, ws.accountId, domain)
  const db = useAdminSupabase(event)
  const [{ data, error }, { count }] = await Promise.all([
    db.from('sites').select('embed_token').eq('id', site.id).single(),
    db.from('articles').select('id', { count: 'exact', head: true }).eq('site_id', site.id).not('embed_published_at', 'is', null)
  ])
  if (error) dbError(error, 'load embed token')
  return { ...embedLinks(event, data.embed_token as string), count: count ?? 0 }
}

/** Makes the old embed links stop working and gives the website new ones. */
export async function rotateEmbedToken(event: H3Event, ws: Workspace, domain: string): Promise<EmbedInfo> {
  const site = await siteByDomain(event, ws.accountId, domain)
  const db = useAdminSupabase(event)
  const token = crypto.randomUUID().replace(/-/g, '')
  const { error } = await db.from('sites').update({ embed_token: token }).eq('id', site.id).eq('user_id', ws.accountId)
  if (error) dbError(error, 'change embed token')
  await logActivity(event, ws, 'embed.rotate', `Changed the embed links for ${site.domain}`)
  return embedLinks(event, token)
}

/** Switches one article on or off for the website's embed. Only written articles can be switched on. */
export async function setEmbedPublish(event: H3Event, ws: Workspace, id: string, enabled: boolean): Promise<void> {
  const db = useAdminSupabase(event)
  const { data, error } = await db.from('articles').select('id, status, html').eq('id', id).eq('user_id', ws.accountId).maybeSingle()
  if (error) dbError(error, 'load article')
  if (!data) throw createError({ statusCode: 404, message: 'Article not found.' })
  if (enabled && (!data.html || !['draft', 'published'].includes(data.status as string))) {
    throw createError({ statusCode: 409, message: 'Write the article first, then publish it to your embed.' })
  }
  const { error: saveError } = await db.from('articles').update({ embed_published_at: enabled ? new Date().toISOString() : null }).eq('id', id).eq('user_id', ws.accountId)
  if (saveError) dbError(saveError, 'save embed publishing')
}

interface Row {
  title: string | null; topic: string; slug: string | null; id: string; meta_description: string | null; html: string | null
  image_path: string | null; image_alt: string | null; embed_published_at: string; updated_at: string
}

/** The public articles of the website that owns this token, newest first. `null` when the token is unknown. */
export async function loadEmbed(token: string, limit = 50): Promise<{ domain: string; articles: EmbedArticle[] } | null> {
  if (!/^[a-f0-9]{32}$/.test(token)) return null
  const db = useAdminSupabase()
  const { data: site, error } = await db.from('sites').select('id, domain').eq('embed_token', token).maybeSingle()
  if (error) dbError(error, 'find embed')
  if (!site) return null
  const { data, error: listError } = await db.from('articles')
    .select('id, title, topic, slug, meta_description, html, image_path, image_alt, embed_published_at, updated_at')
    .eq('site_id', site.id).not('embed_published_at', 'is', null).not('html', 'is', null).order('embed_published_at', { ascending: false }).limit(limit)
  if (listError) dbError(listError, 'list embed articles')
  const url = (path: string) => db.storage.from(ARTICLE_BUCKET).getPublicUrl(path).data.publicUrl
  return {
    domain: site.domain as string,
    articles: (data as Row[]).map(r => ({
      title: r.title ?? r.topic, slug: r.slug || r.id, description: r.meta_description ?? '', html: r.html ?? '',
      imageUrl: r.image_path ? url(r.image_path) : null, imageAlt: r.image_alt ?? '', publishedAt: r.embed_published_at, updatedAt: r.updated_at
    }))
  }
}

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function buildFeed(event: H3Event, token: string, domain: string, articles: EmbedArticle[]): string {
  const base = baseUrl(event)
  const items = articles.map((a) => {
    const link = `${base}/embed/${token}/post/${encodeURIComponent(a.slug)}`
    const image = a.imageUrl ? `<p><img src="${xml(a.imageUrl)}" alt="${xml(a.imageAlt)}"></p>` : ''
    return `    <item>
      <title>${xml(a.title)}</title>
      <link>${xml(link)}</link>
      <guid isPermaLink="true">${xml(link)}</guid>
      <pubDate>${new Date(a.publishedAt).toUTCString()}</pubDate>
      <description>${xml(a.description)}</description>
      <content:encoded><![CDATA[${image}${a.html.replace(/]]>/g, ']]&gt;')}]]></content:encoded>${a.imageUrl ? `\n      <enclosure url="${xml(a.imageUrl)}" type="image/${a.imageUrl.endsWith('.png') ? 'png' : a.imageUrl.endsWith('.webp') ? 'webp' : 'jpeg'}" length="0"/>` : ''}
    </item>`
  }).join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${xml(domain)} articles</title>
    <link>https://${xml(domain)}</link>
    <description>Articles from ${xml(domain)}</description>
    <atom:link href="${xml(`${base}/embed/${token}/feed.xml`)}" rel="self" type="application/rss+xml"/>
${items}
  </channel>
</rss>
`
}

/** A plain page for one article, for links from the feed and for iframes. */
export function buildPostPage(a: EmbedArticle, domain: string): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${xml(a.title)}</title><meta name="description" content="${xml(a.description)}"><meta name="robots" content="noindex">
<style>body{font:17px/1.7 system-ui,-apple-system,Segoe UI,sans-serif;color:#1f2937;margin:0;padding:24px}main{max-width:720px;margin:0 auto}h1{font-size:2rem;line-height:1.2}h2{margin-top:2rem}img.cover{width:100%;border-radius:12px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #e5e7eb;padding:8px;text-align:left}a{color:#6c47ff}</style>
</head><body><main><article><h1>${xml(a.title)}</h1>${a.imageUrl ? `<img class="cover" src="${xml(a.imageUrl)}" alt="${xml(a.imageAlt)}">` : ''}${a.html}</article><p><small>From ${xml(domain)}</small></p></main></body></html>`
}

/** The script a website pastes into a page. It shows the article list and opens an article in place. */
export const WIDGET_SCRIPT = `(function(){
  var s = document.currentScript; if (!s) return;
  var base = s.src.replace(/\\/widget\\.js(\\?.*)?$/, '');
  var target = document.getElementById(s.getAttribute('data-target') || 'postingexpress-articles');
  if (!target) { target = document.createElement('div'); s.parentNode.insertBefore(target, s); }
  var limit = parseInt(s.getAttribute('data-limit') || '12', 10);
  var css = '.sx{font:16px/1.6 system-ui,-apple-system,Segoe UI,sans-serif;color:#1f2937}.sx *{box-sizing:border-box}.sx-grid{display:grid;gap:20px;grid-template-columns:repeat(auto-fill,minmax(260px,1fr))}.sx-card{border:1px solid #e5e7eb;border-radius:14px;overflow:hidden;background:#fff;cursor:pointer;transition:box-shadow .15s}.sx-card:hover{box-shadow:0 6px 20px rgba(0,0,0,.08)}.sx-card img{width:100%;aspect-ratio:16/9;object-fit:cover;display:block}.sx-card div{padding:14px 16px}.sx-card h3{margin:0 0 6px;font-size:1.05rem;line-height:1.3}.sx-card p{margin:0;color:#6b7280;font-size:.9rem}.sx-back{background:none;border:0;color:#6c47ff;font-weight:700;cursor:pointer;padding:0 0 12px}.sx-art img{max-width:100%;border-radius:12px}.sx-art table{border-collapse:collapse;width:100%}.sx-art td,.sx-art th{border:1px solid #e5e7eb;padding:8px;text-align:left}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  var root = document.createElement('div'); root.className = 'sx'; target.appendChild(root);
  var list = [];
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  function show(i) {
    var a = list[i]; root.innerHTML = '';
    var back = el('button', 'sx-back', '\\u2190 All articles'); back.onclick = home; root.appendChild(back);
    var art = el('article', 'sx-art'); art.appendChild(el('h2', '', a.title));
    if (a.imageUrl) { var im = document.createElement('img'); im.src = a.imageUrl; im.alt = a.imageAlt || ''; art.appendChild(im); }
    var body = document.createElement('div'); body.innerHTML = a.html; art.appendChild(body); root.appendChild(art);
    root.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function home() {
    root.innerHTML = ''; var grid = el('div', 'sx-grid');
    list.forEach(function (a, i) {
      var c = el('div', 'sx-card');
      if (a.imageUrl) { var im = document.createElement('img'); im.src = a.imageUrl; im.alt = a.imageAlt || ''; im.loading = 'lazy'; c.appendChild(im); }
      var d = el('div'); d.appendChild(el('h3', '', a.title)); d.appendChild(el('p', '', a.description)); c.appendChild(d);
      c.onclick = function () { show(i); }; grid.appendChild(c);
    });
    root.appendChild(grid);
  }
  fetch(base + '/articles.json?limit=' + limit).then(function (r) { return r.json(); }).then(function (j) { list = j.articles || []; home(); }).catch(function () {});
})();
`
