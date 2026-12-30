// Checks the free schema and llms.txt generators.  Run: npm run test:generators
import assert from 'node:assert/strict'
import { buildSchema, emptyFields, toScriptTag } from '../shared/utils/schemaBuilder.ts'
import { buildLlmsTxt } from '../shared/utils/llmsTxt.ts'

// Empty fields are dropped; an empty address disappears completely.
const f = { ...emptyFields(), name: 'Blue Door Cafe', url: 'https://bluedoor.example', city: 'Hong Kong', country: 'HK' }
const lb = buildSchema('local-business', f)
assert.equal(lb['@type'], 'LocalBusiness')
assert.equal(lb.name, 'Blue Door Cafe')
assert.deepEqual(lb.address, { '@type': 'PostalAddress', addressLocality: 'Hong Kong', addressCountry: 'HK' })
assert.equal('telephone' in lb, false)
assert.equal('openingHours' in lb, false)

// With no address at all, the address block is left out.
assert.equal('address' in buildSchema('local-business', { ...emptyFields(), name: 'X' }), false)

// FAQ keeps only complete question and answer pairs.
const faq = buildSchema('faq', { ...emptyFields(), faq: [{ q: 'Open on Sundays?', a: 'Yes, 10am to 6pm.' }, { q: 'Half filled', a: '' }] })
assert.equal(faq.mainEntity.length, 1)
assert.equal(faq.mainEntity[0].acceptedAnswer.text, 'Yes, 10am to 6pm.')

// Product price only appears when a price is given.
assert.equal('offers' in buildSchema('product', { ...emptyFields(), name: 'Tea' }), false)
assert.equal(buildSchema('product', { ...emptyFields(), name: 'Tea', price: '9.50' }).offers.priceCurrency, 'USD')

// Text can never close the script tag early.
const tag = toScriptTag(buildSchema('article', { ...emptyFields(), headline: 'x</script><b>' }))
assert.equal(tag.split('</script>').length, 2)

// llms.txt layout.
const txt = buildLlmsTxt({
  name: 'Blue Door', summary: 'A cafe\nin Hong Kong.', details: '',
  sections: [{ heading: 'Menu', links: [{ title: 'Drinks', url: 'https://b.example/drinks', note: 'All drinks' }, { title: '', url: '', note: '' }] }, { heading: 'Empty', links: [] }]
})
assert.equal(txt, '# Blue Door\n\n> A cafe in Hong Kong.\n\n## Menu\n- [Drinks](https://b.example/drinks): All drinks\n')

console.log('generators: all checks passed')
