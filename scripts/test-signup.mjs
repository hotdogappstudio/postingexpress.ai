// Checks the free homepage check a visitor sees before signing up (what each fact about the homepage is turned into)
// and the admin's count of where people stop in the sign-up box. No website is downloaded, and no database and no AI
// is used. Run: npm run test:signup
import { build } from 'esbuild'
import { pathToFileURL } from 'node:url'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const dir = mkdtempSync(join(tmpdir(), 'signup-'))
const load = async (entry, name) => {
  const out = join(dir, `${name}.mjs`)
  await build({ stdin: { contents: `export * from '${entry}'`, resolveDir: process.cwd(), loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' })
  return import(pathToFileURL(out).href)
}

const { quickFindings, QUICK_LOCKED, quickFixes, QUICK_FIX_COUNT, speedFinding, speedStatus, homeAddress } = await load('./shared/utils/quickCheck.ts', 'quick')
const { seoCriteria, geoCriteria } = await load('./shared/utils/criteria.ts', 'criteria')
const { buildSignupFunnel, SIGNUP_STEPS, isSignupStep } = await load('./shared/utils/signupSteps.ts', 'steps')

// ---------- The homepage check ----------

// A homepage with everything in order.
const fine = {
  host: 'shop.example', home: 'https://www.shop.example/', https: true, httpToHttps: true,
  title: 'Shop Example: fresh flowers in Hong Kong', description: 'x'.repeat(120), titleLength: 42, descriptionLength: 120,
  viewport: true, h1: 1, images: 8, imagesBare: 0, imagesNamed: 8, sitemap: true, sitemapPages: 40, sitemapMore: false,
  sitemapLatest: '2026-12-01T00:00:00.000Z', noindex: false, botsBlocked: 0, botsBlockedNames: [], botsChecked: 8, llmsTxt: true,
  schema: true, schemaTypes: ['Organization'], address: true, phone: true, lang: true, langCode: 'en', platform: 'Shopify', words: 600,
  faq: true, rating: true
}
const of = (facts, id) => quickFindings(facts).find(f => f.id === id)
const all = quickFindings(fine)

// Every one of the 16 checks is either answered from the homepage or listed as needing the whole website: never both,
// never neither. A check added to the list later must be put in one of the two.
const ids = [...seoCriteria, ...geoCriteria].map(c => c.id)
assert.equal(ids.length, 16)
assert.deepEqual([...all.map(f => f.id), ...QUICK_LOCKED].sort(), [...ids].sort())
assert.equal(new Set(all.map(f => f.id)).size, all.length, 'one finding per check')
assert.equal(all.length, 10)
assert.ok(all.every(f => f.good), 'a homepage in order passes every check it can answer')

// Titles and descriptions: the same limits as the full scan (10 to 65 and 50 to 160 characters).
assert.equal(of({ ...fine, titleLength: 0 }, 'titles').good, false)
assert.match(of({ ...fine, titleLength: 0 }, 'titles').text, /no title/)
assert.equal(of({ ...fine, titleLength: 9 }, 'titles').good, false)
assert.equal(of({ ...fine, titleLength: 10 }, 'titles').good, true)
assert.equal(of({ ...fine, titleLength: 65 }, 'titles').good, true)
assert.deepEqual(of({ ...fine, titleLength: 66 }, 'titles').values, { count: 66 })
assert.match(of({ ...fine, descriptionLength: 0 }, 'titles').text, /no summary/)
assert.equal(of({ ...fine, descriptionLength: 49 }, 'titles').good, false)
assert.equal(of({ ...fine, descriptionLength: 50 }, 'titles').good, true)
assert.equal(of({ ...fine, descriptionLength: 160 }, 'titles').good, true)
assert.deepEqual(of({ ...fine, descriptionLength: 161 }, 'titles').values, { count: 161 })
// A missing title is named before a missing description.
assert.match(of({ ...fine, titleLength: 0, descriptionLength: 0 }, 'titles').text, /no title/)

// Secure connection: no https at all is a different finding from https that http does not forward to.
assert.match(of({ ...fine, https: false, httpToHttps: false }, 'https').text, /does not open on a secure connection/)
assert.match(of({ ...fine, httpToHttps: false }, 'https').text, /does not forward/)
assert.equal(of({ ...fine, httpToHttps: false }, 'https').good, false)

// Headings: exactly one main heading.
assert.equal(of({ ...fine, h1: 0 }, 'headings').good, false)
assert.deepEqual(of({ ...fine, h1: 3 }, 'headings').values, { count: 3 })

// Photos: none to check is not a problem; any without a description is, with the numbers.
assert.equal(of({ ...fine, images: 0, imagesBare: 0 }, 'images').good, true)
assert.match(of({ ...fine, images: 0, imagesBare: 0 }, 'images').text, /No photos/)
assert.deepEqual(of({ ...fine, images: 12, imagesBare: 5 }, 'images').values, { count: 5, total: 12 })
assert.equal(of({ ...fine, images: 12, imagesBare: 5 }, 'images').good, false)

// Indexing: a page that asks not to be listed is the bigger problem, so it is named before a missing sitemap.
assert.match(of({ ...fine, noindex: true, sitemap: false }, 'indexing').text, /noindex/)
assert.match(of({ ...fine, sitemap: false }, 'indexing').text, /No sitemap/)

// AI crawlers, structured data, business details, language.
assert.deepEqual(of({ ...fine, botsBlocked: 3 }, 'crawlers').values, { count: 3, total: 8 })
assert.equal(of({ ...fine, botsBlocked: 3 }, 'crawlers').good, false)
assert.equal(of({ ...fine, schema: false }, 'schema').good, false)
assert.equal(of({ ...fine, phone: false }, 'details').good, false)
assert.equal(of({ ...fine, address: false }, 'details').good, false)
assert.equal(of({ ...fine, lang: false }, 'languages').good, false)
assert.equal(of({ ...fine, viewport: false }, 'mobile').good, false)

// Every sentence is one whole sentence with a full stop, and its {names} are all handed over.
for (const facts of [fine, { ...fine, titleLength: 80, h1: 2, images: 4, imagesBare: 4, botsBlocked: 8, https: false, httpToHttps: false, sitemap: false, schema: false, address: false, lang: false, viewport: false }]) {
  for (const f of quickFindings(facts)) {
    assert.match(f.text, /\.$/, f.text)
    for (const [, name] of f.text.matchAll(/\{(\w+)\}/g)) assert.ok(f.values && name in f.values, `${f.text} is missing {${name}}`)
  }
}

// Page speed: Google's score, marked by the full scan's rule (the score becomes a mark out of 10; 8 or more is good).
assert.equal(speedStatus(75), 'good')
assert.equal(speedStatus(74), 'fair')
assert.equal(speedStatus(45), 'fair')
assert.equal(speedStatus(44), 'poor')
assert.equal(speedFinding({ score: 91, lcpMs: 1800 }).good, true)
assert.equal(speedFinding({ score: 38, lcpMs: null }).good, false)
assert.deepEqual(speedFinding({ score: 38, lcpMs: null }).values, { score: 38 })
// It is one of the checks listed as needing a scan until Google has answered, so it is never counted twice.
assert.equal(speedFinding({ score: 38, lcpMs: null }).id, 'speed')
assert.ok(QUICK_LOCKED.includes('speed'))

// The first things to fix: only checks that did not pass, the most serious first, three at most.
assert.deepEqual(quickFixes(all), [])
const broken = { ...fine, https: false, httpToHttps: false, noindex: true, botsBlocked: 2, viewport: false, titleLength: 0, schema: false, h1: 0, address: false, images: 4, imagesBare: 4, lang: false }
assert.equal(QUICK_FIX_COUNT, 3)
assert.deepEqual(quickFixes(quickFindings(broken)).map(f => f.id), ['https', 'indexing', 'crawlers'])
assert.deepEqual(quickFixes(quickFindings({ ...fine, lang: false, h1: 2 })).map(f => f.id), ['headings', 'languages'])
// Every check the homepage can fail has a fix to show, with what to do and why, and page speed is not among them.
const everyFix = quickFixes([...quickFindings(broken), speedFinding({ score: 10, lcpMs: null })], 99)
assert.deepEqual(everyFix.map(f => f.id).sort(), quickFindings(broken).map(f => f.id).sort())
for (const fix of everyFix) {
  assert.ok(fix.title && !/\.$/.test(fix.title), `${fix.id}: a title with no full stop`)
  assert.match(fix.why, /\.$/, `${fix.id}: why it matters is a whole sentence`)
}

// The address handed to Google's speed test: a plain public homepage, nothing else.
assert.equal(homeAddress('https://www.Shop.example/'), 'https://www.shop.example/')
assert.equal(homeAddress('http://shop.example/some/page?x=1'), 'http://shop.example/')
assert.equal(homeAddress('https://shop.example:8443/'), '')
assert.equal(homeAddress('https://user:pass@shop.example/'), '')
assert.equal(homeAddress('https://localhost/'), '')
assert.equal(homeAddress('https://192.168.1.10/'), '')
assert.equal(homeAddress('ftp://shop.example/'), '')
assert.equal(homeAddress('shop.example'), '')

// ---------- Where people stop ----------

assert.equal(isSignupStep('plan'), true)
assert.equal(isSignupStep('role'), false)

const rows = buildSignupFunnel([
  { step: 'opened', device: 'mobile', times: 150 }, { step: 'opened', device: 'desktop', times: 50 },
  { step: 'signup', device: 'mobile', times: 60 }, { step: 'signup', device: 'desktop', times: 40 },
  { step: 'email', device: 'mobile', times: 10 }, { step: 'social', device: 'mobile', times: 20 }, { step: 'social', device: 'desktop', times: 20 },
  { step: 'plan', device: 'desktop', times: 30 },
  { step: 'payment', device: 'desktop', times: 12 },
  { step: 'checkout', device: 'desktop', times: 6 },
  { step: 'started', device: 'desktop', times: 3 },
  { step: 'something-else', device: 'desktop', times: 999 } // a step this version does not know is left out
])
assert.deepEqual(rows.map(r => r.key), ['opened', 'signup', 'account', 'plan', 'payment', 'checkout', 'started'])
assert.deepEqual(rows.map(r => r.value), [200, 100, 50, 30, 12, 6, 3])
// Email sign-ups and social logins are one line, and the line says how many of each.
assert.match(rows[2].detail, /10 with email, 40 pressed a social login/)
// Each line says what share of the step before came this far, and the share on a phone.
assert.match(rows[1].detail, /^50% of the step before · 60% on a phone$/)
assert.match(rows[0].detail, /^75% on a phone$/)
assert.match(rows[6].detail, /^50% of the step before · 0% on a phone$/)
// Every step that is counted shows on a line.
assert.deepEqual([...SIGNUP_STEPS].sort(), ['checkout', 'email', 'opened', 'payment', 'plan', 'signup', 'social', 'started'])

// Nothing counted yet: seven lines of zero, and no percentages made up from nothing.
const empty = buildSignupFunnel([])
assert.equal(empty.length, 7)
assert.ok(empty.every(r => r.value === 0 && r.detail === ''))
// A step that was reached although the one before it was not (someone came back already logged in) shows no share.
const late = buildSignupFunnel([{ step: 'plan', device: 'mobile', times: 2 }])
assert.equal(late[3].detail, '100% on a phone')

// ---------- Google login tapped inside an in-app browser ----------
// Google refuses to log people in there, so the page opens itself in the phone's own browser (shared/utils/inAppBrowser.ts).
const { isInAppBrowser, externalBrowserLink, CONTINUE_LOGIN_PARAM } = await load('./shared/utils/inAppBrowser.ts', 'inapp')
const UA = {
  instagramAndroid: 'Mozilla/5.0 (Linux; Android 14; SM-S918N Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 Instagram 361.0.0.46.88 Android (34/14; 480dpi; 1080x2340; samsung; SM-S918N; dm3q; qcom; ko_KR; 674675155)',
  instagramIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 Instagram 361.0.0.35.82 (iPhone15,3; iOS 18_1; ko_KR; ko; scale=3.00; 1290x2796; 674117118)',
  instagramOldIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/20H19 Instagram 361.0.0.35.82 (iPhone10,4; iOS 16_7; ko_KR; ko; scale=2.00; 750x1334; 674117118)',
  facebookIpad: 'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/21F79 [FBAN/FBIOS;FBAV/470.0.0.40.109;FBDV/iPad13,1;FBSN/iPadOS;FBSV/17.5]',
  kakaoIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 11.2.1',
  naverIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 NAVER(inapp; search; 2000; 12.9.3; 15PRO)',
  chromeAndroid: 'Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  safariIphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  chromeDesktop: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
}
for (const name of ['instagramAndroid', 'instagramIphone', 'instagramOldIphone', 'facebookIpad', 'kakaoIphone', 'naverIphone']) assert.equal(isInAppBrowser(UA[name]), true, name)
for (const name of ['chromeAndroid', 'safariIphone', 'chromeDesktop']) assert.equal(isInAppBrowser(UA[name]), false, name)

const resume = `https://www.seoexpress.ai/scan?site=shop.example&utm_source=ig&${CONTINUE_LOGIN_PARAM}=google`
// Android: Chrome is asked to open the page; when Chrome is missing the in-app browser loads the page itself.
assert.equal(
  externalBrowserLink(resume, UA.instagramAndroid),
  `intent://www.seoexpress.ai/scan?site=shop.example&utm_source=ig&continue=google#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(resume)};end`
)
// iPhone and iPad with iOS 17 or newer: Safari is asked to open the page.
assert.equal(externalBrowserLink(resume, UA.instagramIphone), 'x-safari-https://www.seoexpress.ai/scan?site=shop.example&utm_source=ig&continue=google')
assert.match(externalBrowserLink(resume, UA.facebookIpad), /^x-safari-https:\/\/www\.seoexpress\.ai\/scan\?/)
// An older iPhone has no such address, and neither has a page that is not https: the note says how to do it by hand.
assert.equal(externalBrowserLink(resume, UA.instagramOldIphone), null)
assert.equal(externalBrowserLink('http://localhost:3000/scan?site=shop.example', UA.instagramAndroid), null)
assert.equal(externalBrowserLink('not an address', UA.instagramAndroid), null)
// The pages use the helpers: a Google login tapped in an in-app browser never goes to Google's error page.
const { readFileSync } = await import('node:fs')
for (const page of ['app/pages/scan.vue', 'app/pages/login.vue']) {
  const source = readFileSync(page, 'utf8')
  assert.match(source, /provider\??\.id === 'google' && isInAppBrowser\(\)/, page)
  assert.match(source, /route\.query\[CONTINUE_LOGIN_PARAM\] === 'google'/, page)
  assert.match(source, /<InAppGoogleNote v-if="googleNoteUrl"/, page)
}

// ---------- The website a visitor types into a "check my website" form ----------
const { cleanDomain, domainProblem } = await load('./shared/utils/domain.ts', 'domain')
// What was accepted before is read the same way as before.
assert.equal(cleanDomain('https://www.Shop.com/page?x=1'), 'shop.com')
assert.equal(cleanDomain('  yourshop.com  '), 'yourshop.com')
assert.equal(cleanDomain('shop.example.co.kr'), 'shop.example.co.kr')
assert.equal(cleanDomain('you@shop.com'), '')
assert.equal(cleanDomain(''), '')
assert.equal(cleanDomain('myshop'), '')
// What a phone keyboard does to an address no longer gets it refused.
assert.equal(cleanDomain('Myshop. com'), 'myshop.com')
assert.equal(cleanDomain('my shop.com'), 'myshop.com')
assert.equal(cleanDomain('myshop.com.'), 'myshop.com')
assert.equal(cleanDomain('myshop,com'), 'myshop.com')
assert.equal(cleanDomain('ｍｙｓｈｏｐ。ｃｏｍ'), 'myshop.com')
assert.equal(cleanDomain('https:/myshop.com'), 'myshop.com')
assert.equal(cleanDomain('https//www.myshop.com/'), 'myshop.com')
assert.equal(cleanDomain('https.com'), 'https.com')
assert.equal(cleanDomain('한글몰.kr'), '한글몰.kr')
// A refusal says what to change.
assert.equal(domainProblem('myshop.com'), null)
assert.deepEqual(domainProblem('   '), { reason: 'empty', example: '' })
assert.deepEqual(domainProblem('https://'), { reason: 'empty', example: '' })
assert.deepEqual(domainProblem('you@shop.com'), { reason: 'email', example: '' })
assert.deepEqual(domainProblem('MyShop2026'), { reason: 'ending', example: 'myshop2026.com' })
assert.deepEqual(domainProblem('담담몰'), { reason: 'ending', example: '담담몰.com' })
// Not a plain name: the form falls back on its usual example.
assert.deepEqual(domainProblem('my_shop!'), { reason: 'ending', example: '' })
for (const page of ['app/pages/index.vue', 'app/pages/free-check.vue', 'app/pages/results.vue']) {
  const source = readFileSync(page, 'utf8')
  assert.match(source, /error\.value = websiteFormError\(domain\.value\)/, page)
  // Every website box: no capital first letter and no autocorrect from the phone.
  const boxes = source.match(/<input [^>]*v-model="domain"[^>]*>/g) ?? []
  assert.ok(boxes.length >= 1 && boxes.every(box => box.includes('autocapitalize="off"') && box.includes('autocorrect="off"') && box.includes('inputmode="url"')), page)
}

// A later sign-up must not replace the password of an email that was never confirmed, and the confirmation link
// must ask the person who opened the mailbox to choose the password.
const signupSrc = readFileSync('server/api/auth/signup.post.ts', 'utf8')
assert.doesNotMatch(signupSrc, /updateUserById/, 'sign-up does not replace the password of an unconfirmed account')
const verifySrc = readFileSync('server/api/auth/verify-email.post.ts', 'utf8')
assert.match(verifySrc, /updateUser\(\{ password \}\)/, 'confirming the email saves the password chosen on that page')
assert.match(verifySrc, /markPasswordChosen/, 'that password is the one the person chose')
const googleSrc = readFileSync('server/api/auth/google/callback.get.ts', 'utf8')
assert.ok(googleSrc.indexOf('retireUnconfirmedPassword') < googleSrc.indexOf('signInWithIdToken'), 'Google login replaces an unconfirmed password before the email is confirmed')
assert.match(googleSrc, /email_verified !== true/, 'Google login needs a verified email')
const { verifyEmailSchema } = await load('./shared/utils/schemas.ts', 'verify')
assert.equal(verifyEmailSchema.safeParse({ tokenHash: '1234567890', password: 'abcdefg1' }).success, true)
assert.equal(verifyEmailSchema.safeParse({ tokenHash: '1234567890' }).success, false, 'the confirmation link alone is not enough')

console.log('free check and sign-up steps: all checks passed')
