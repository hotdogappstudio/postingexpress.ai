// What kind of business a website is, from two fixed lists, so customers can be counted and compared by kind
// (the admin's future Analysis tab). A small AI call picks one of each after a scan; nobody types them.

export const SITE_CATEGORIES = [
  { id: 'food_drink', label: 'Food & drink', hint: 'restaurants, cafes, bakeries, food and drink brands, catering' },
  { id: 'beauty_wellness', label: 'Beauty & wellness', hint: 'salons, spas, skincare, cosmetics, massage, fitness studios, yoga' },
  { id: 'health', label: 'Health & medical', hint: 'clinics, dentists, pharmacies, supplements, medical devices, therapy' },
  { id: 'fashion', label: 'Fashion & accessories', hint: 'clothing, shoes, bags, jewellery, watches, eyewear' },
  { id: 'baby_kids', label: 'Baby & kids', hint: 'baby products, toys, children\'s clothing, maternity' },
  { id: 'home_living', label: 'Home & living', hint: 'furniture, homeware, appliances, interior design, garden, flowers and gifts' },
  { id: 'home_services', label: 'Home & local services', hint: 'cleaning, repairs, renovation, moving, pest control, laundry, storage' },
  { id: 'education', label: 'Education & training', hint: 'schools, tutoring, courses, language learning, coaching' },
  { id: 'professional', label: 'Professional services', hint: 'law, accounting, consulting, marketing agencies, recruitment, design studios' },
  { id: 'property', label: 'Property & real estate', hint: 'agents, developers, rentals, co-working, property management' },
  { id: 'travel', label: 'Travel & hospitality', hint: 'hotels, tours, travel agencies, attractions, transport, car rental' },
  { id: 'pets', label: 'Pets', hint: 'pet food and supplies, grooming, vets, boarding' },
  { id: 'electronics', label: 'Electronics & gadgets', hint: 'phones, computers, audio, cameras, accessories' },
  { id: 'technology', label: 'Technology & software', hint: 'software, apps, SaaS, IT services, web development' },
  { id: 'finance', label: 'Finance & insurance', hint: 'banking, loans, investing, insurance, payments, crypto' },
  { id: 'automotive', label: 'Cars & transport', hint: 'car sales, parts, servicing, motorcycles, logistics' },
  { id: 'sports_hobbies', label: 'Sports, hobbies & entertainment', hint: 'sports gear, outdoor, games, music, books, art, events, tickets' },
  { id: 'industrial', label: 'Manufacturing & industrial', hint: 'factories, wholesale, machinery, packaging, building materials' },
  { id: 'community', label: 'Non-profit, community & public', hint: 'charities, associations, religious groups, government' },
  { id: 'other', label: 'Other', hint: 'anything that fits none of the above' }
] as const

/** How the business mainly sells. */
export const SELLING_MODELS = [
  { id: 'online_shop', label: 'Online shop', hint: 'sells products through a cart and checkout on the website' },
  { id: 'local', label: 'Local shop or venue', hint: 'customers come to a physical place: a shop, restaurant, clinic, salon, hotel' },
  { id: 'services', label: 'Services', hint: 'sells its time or expertise to people or homes: bookings, quotes, appointments' },
  { id: 'b2b', label: 'Business to business', hint: 'sells to other companies: wholesale, software for companies, industrial supply' },
  { id: 'content', label: 'Content or media', hint: 'a blog, news, community or information site that sells little or nothing itself' }
] as const

export type SiteCategoryId = (typeof SITE_CATEGORIES)[number]['id']
export type SellingModelId = (typeof SELLING_MODELS)[number]['id']

export const SITE_CATEGORY_IDS = SITE_CATEGORIES.map(c => c.id) as [SiteCategoryId, ...SiteCategoryId[]]
export const SELLING_MODEL_IDS = SELLING_MODELS.map(m => m.id) as [SellingModelId, ...SellingModelId[]]

/** The name staff see. An id that is no longer on the list is shown as it is. */
export const siteCategoryLabel = (id: string | null | undefined) => (id ? SITE_CATEGORIES.find(c => c.id === id)?.label ?? id : '')
export const sellingModelLabel = (id: string | null | undefined) => (id ? SELLING_MODELS.find(m => m.id === id)?.label ?? id : '')
