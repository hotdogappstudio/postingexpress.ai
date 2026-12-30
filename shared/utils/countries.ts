// Every country and territory people live in, for the "Which country does your business serve?" question, the
// Settings page and the admin's "Customers by country" box. Codes are ISO 3166-1 (two letters), names are English.

/** The 11 Asian markets we serve first, in the order they are listed at the top of the dropdown. */
export const MAIN_MARKETS = ['HK', 'TW', 'CN', 'JP', 'KR', 'SG', 'MY', 'TH', 'VN', 'ID', 'PH'] as const

/** In A to Z order by name. */
const COUNTRY_NAMES: Record<string, string> = {
  AF: 'Afghanistan', AX: 'Åland Islands', AL: 'Albania', DZ: 'Algeria', AS: 'American Samoa', AD: 'Andorra',
  AO: 'Angola', AI: 'Anguilla', AG: 'Antigua & Barbuda', AR: 'Argentina', AM: 'Armenia', AW: 'Aruba',
  AU: 'Australia', AT: 'Austria', AZ: 'Azerbaijan', BS: 'Bahamas', BH: 'Bahrain', BD: 'Bangladesh',
  BB: 'Barbados', BY: 'Belarus', BE: 'Belgium', BZ: 'Belize', BJ: 'Benin', BM: 'Bermuda',
  BT: 'Bhutan', BO: 'Bolivia', BA: 'Bosnia & Herzegovina', BW: 'Botswana', BR: 'Brazil', VG: 'British Virgin Islands',
  BN: 'Brunei', BG: 'Bulgaria', BF: 'Burkina Faso', BI: 'Burundi', KH: 'Cambodia', CM: 'Cameroon',
  CA: 'Canada', CV: 'Cape Verde', BQ: 'Caribbean Netherlands', KY: 'Cayman Islands', CF: 'Central African Republic', TD: 'Chad',
  CL: 'Chile', CN: 'China', CX: 'Christmas Island', CC: 'Cocos (Keeling) Islands', CO: 'Colombia', KM: 'Comoros',
  CD: 'Congo (DRC)', CG: 'Congo (Republic)', CK: 'Cook Islands', CR: 'Costa Rica', HR: 'Croatia', CU: 'Cuba',
  CW: 'Curaçao', CY: 'Cyprus', CZ: 'Czech Republic', DK: 'Denmark', DJ: 'Djibouti', DM: 'Dominica',
  DO: 'Dominican Republic', EC: 'Ecuador', EG: 'Egypt', SV: 'El Salvador', GQ: 'Equatorial Guinea', ER: 'Eritrea',
  EE: 'Estonia', SZ: 'Eswatini', ET: 'Ethiopia', FK: 'Falkland Islands', FO: 'Faroe Islands', FJ: 'Fiji',
  FI: 'Finland', FR: 'France', GF: 'French Guiana', PF: 'French Polynesia', GA: 'Gabon', GM: 'Gambia',
  GE: 'Georgia', DE: 'Germany', GH: 'Ghana', GI: 'Gibraltar', GR: 'Greece', GL: 'Greenland',
  GD: 'Grenada', GP: 'Guadeloupe', GU: 'Guam', GT: 'Guatemala', GG: 'Guernsey', GN: 'Guinea',
  GW: 'Guinea-Bissau', GY: 'Guyana', HT: 'Haiti', HN: 'Honduras', HK: 'Hong Kong', HU: 'Hungary',
  IS: 'Iceland', IN: 'India', ID: 'Indonesia', IR: 'Iran', IQ: 'Iraq', IE: 'Ireland',
  IM: 'Isle of Man', IL: 'Israel', IT: 'Italy', CI: 'Ivory Coast', JM: 'Jamaica', JP: 'Japan',
  JE: 'Jersey', JO: 'Jordan', KZ: 'Kazakhstan', KE: 'Kenya', KI: 'Kiribati', XK: 'Kosovo',
  KW: 'Kuwait', KG: 'Kyrgyzstan', LA: 'Laos', LV: 'Latvia', LB: 'Lebanon', LS: 'Lesotho',
  LR: 'Liberia', LY: 'Libya', LI: 'Liechtenstein', LT: 'Lithuania', LU: 'Luxembourg', MO: 'Macau',
  MG: 'Madagascar', MW: 'Malawi', MY: 'Malaysia', MV: 'Maldives', ML: 'Mali', MT: 'Malta',
  MH: 'Marshall Islands', MQ: 'Martinique', MR: 'Mauritania', MU: 'Mauritius', YT: 'Mayotte', MX: 'Mexico',
  FM: 'Micronesia', MD: 'Moldova', MC: 'Monaco', MN: 'Mongolia', ME: 'Montenegro', MS: 'Montserrat',
  MA: 'Morocco', MZ: 'Mozambique', MM: 'Myanmar', NA: 'Namibia', NR: 'Nauru', NP: 'Nepal',
  NL: 'Netherlands', NC: 'New Caledonia', NZ: 'New Zealand', NI: 'Nicaragua', NE: 'Niger', NG: 'Nigeria',
  NU: 'Niue', NF: 'Norfolk Island', KP: 'North Korea', MK: 'North Macedonia', MP: 'Northern Mariana Islands', NO: 'Norway',
  OM: 'Oman', PK: 'Pakistan', PW: 'Palau', PS: 'Palestine', PA: 'Panama', PG: 'Papua New Guinea',
  PY: 'Paraguay', PE: 'Peru', PH: 'Philippines', PN: 'Pitcairn Islands', PL: 'Poland', PT: 'Portugal',
  PR: 'Puerto Rico', QA: 'Qatar', RE: 'Réunion', RO: 'Romania', RU: 'Russia', RW: 'Rwanda',
  WS: 'Samoa', SM: 'San Marino', ST: 'São Tomé & Príncipe', SA: 'Saudi Arabia', SN: 'Senegal', RS: 'Serbia',
  SC: 'Seychelles', SL: 'Sierra Leone', SG: 'Singapore', SX: 'Sint Maarten', SK: 'Slovakia', SI: 'Slovenia',
  SB: 'Solomon Islands', SO: 'Somalia', ZA: 'South Africa', KR: 'South Korea', SS: 'South Sudan', ES: 'Spain',
  LK: 'Sri Lanka', BL: 'St. Barthélemy', SH: 'St. Helena', KN: 'St. Kitts & Nevis', LC: 'St. Lucia', MF: 'St. Martin',
  PM: 'St. Pierre & Miquelon', VC: 'St. Vincent & Grenadines', SD: 'Sudan', SR: 'Suriname', SJ: 'Svalbard & Jan Mayen', SE: 'Sweden',
  CH: 'Switzerland', SY: 'Syria', TW: 'Taiwan', TJ: 'Tajikistan', TZ: 'Tanzania', TH: 'Thailand',
  TL: 'Timor-Leste', TG: 'Togo', TK: 'Tokelau', TO: 'Tonga', TT: 'Trinidad & Tobago', TN: 'Tunisia',
  TR: 'Turkey', TM: 'Turkmenistan', TC: 'Turks & Caicos Islands', TV: 'Tuvalu', VI: 'U.S. Virgin Islands', UG: 'Uganda',
  UA: 'Ukraine', AE: 'United Arab Emirates', GB: 'United Kingdom', US: 'United States', UY: 'Uruguay', UZ: 'Uzbekistan',
  VU: 'Vanuatu', VA: 'Vatican City', VE: 'Venezuela', VN: 'Vietnam', WF: 'Wallis & Futuna', EH: 'Western Sahara',
  YE: 'Yemen', ZM: 'Zambia', ZW: 'Zimbabwe'
}

export interface Country { code: string; name: string }

const toCountry = (code: string): Country => ({ code, name: COUNTRY_NAMES[code]! })

/** The main markets, in their fixed order. */
export const MAIN_COUNTRIES: Country[] = MAIN_MARKETS.map(toCountry)
/** Every other country, A to Z. */
export const OTHER_COUNTRIES: Country[] = Object.keys(COUNTRY_NAMES).filter(c => !(MAIN_MARKETS as readonly string[]).includes(c)).map(toCountry)
/** The whole list as the dropdown shows it: the main markets first, then the rest A to Z. Each country appears once. */
export const COUNTRIES: Country[] = [...MAIN_COUNTRIES, ...OTHER_COUNTRIES]

/** True for a code on the list. Anything else (blank, free text, a code we do not list) is not a country. */
export const isCountry = (code: unknown): code is string => typeof code === 'string' && Object.hasOwn(COUNTRY_NAMES, code)
export const isMainMarket = (code: string) => (MAIN_MARKETS as readonly string[]).includes(code)

/** The English name for a code. A code that is not on the list is shown as it is; blank stays blank. */
export const countryName = (code: string | null | undefined) => (code ? COUNTRY_NAMES[code] ?? code : '')

/** Tidies what a form or a request header sent: `hk` becomes `HK`; anything that is not a listed country becomes ''. */
export function cleanCountry(raw: unknown): string {
  const code = typeof raw === 'string' ? raw.trim().toUpperCase() : ''
  return isCountry(code) ? code : ''
}

/**
 * Where the business is, in words, from the country and the optional city or area: `Mong Kok, Hong Kong`.
 * A city box that already names the country (`Mong Kok, Hong Kong`) is left as typed.
 */
export function placeText(country: string, city = ''): string {
  const name = countryName(country)
  const where = city.trim().replace(/\s+/g, ' ').replace(/[,\s]+$/, '')
  if (!where) return name
  return !name || where.toLowerCase().includes(name.toLowerCase()) ? where : `${where}, ${name}`
}

/**
 * The service area the owner typed, for a form or a summary line. A blank answer is saved as the business's own place,
 * so that case comes back blank again: the box stays empty and follows the location if the owner changes it.
 */
export const typedServiceArea = (place: { location: string; serviceArea: string } | null | undefined): string =>
  place && place.serviceArea !== place.location ? place.serviceArea : ''
