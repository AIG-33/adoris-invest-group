/** WHX Dubai 2027 (IVD GROUP stand): popup + announcement bar on these sites until the show ends. */
export const WHX_POPUP_DOMAINS = new Set(['adorisgroup.com', 'ivdgroup.eu', 'shop.samplify.org', 'ivd.by'])

/** Keep in sync with the end date in public/whx-popup.js. */
export const WHX_ENDS_AT = Date.parse('2027-01-29T00:00:00+04:00')

export function showsWhx(domain: string | null | undefined): boolean {
  return !!domain && WHX_POPUP_DOMAINS.has(domain) && Date.now() < WHX_ENDS_AT
}
