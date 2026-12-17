'use client'

import Link from 'next/link'
import Image from 'next/image'
import { useSession, signOut } from 'next-auth/react'
import { Search, ShoppingCart, User, LogOut, Package, Calendar, ChevronDown, Building2, ExternalLink, Download, FileText, Menu, X, HelpCircle, Handshake, ClipboardList, Store, Zap } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, useEffect, useRef } from 'react'
import type { CompanyConfig } from '@/lib/company-types'
import { getProductUrl } from '@/lib/product-url'
import { portalUrl } from '@/lib/supplier-portal'
import { ExternalLink as PortalLink } from '@/components/external-link'
import { showsWhx } from '@/lib/whx'

// Normalize logo URL to ensure it starts with a slash
function normalizeLogoUrl(logo: string | null | undefined): string {
  if (!logo) {
    return '/logo.png'
  }
  
  // If logo is already a full URL, return as is
  if (logo.startsWith('http://') || logo.startsWith('https://')) {
    return logo
  }
  
  // Ensure logo starts with a slash
  return logo.startsWith('/') ? logo : `/${logo}`
}
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { PriceToConfirm } from '@/components/price-to-confirm'

interface SearchResult {
  id: string
  name: string
  sku: string
  slug: string
  price: number
  priceToConfirm?: boolean
  imageUrl: string | null
  category: { name: string } | null
  manufacturer: { name: string; slug: string } | null
}

interface NavTranslations {
  home: string
  products: string
  catalog: string
  company: string
  about: string
  team: string
  exhibitions: string
  terms: string
  faq: string
  account: string
  cart: string
  checkout: string
  login: string
  logout: string
  admin: string
  bulkOrder: string
  supplier: string
  supplierPortal: string
  becomeSupplier: string
  opensInNewTab: string
  search: string
}

interface HeaderClientProps {
  company: CompanyConfig | null
  translations: NavTranslations
  language?: 'en' | 'ru'
}

// Top "announcement" strip — short marketing line that doubles as a CTA.
// Lives in the very top utility bar (above the main header) so we use the
// real estate that previously held an empty "Shop |" placeholder.
const ANNOUNCEMENT = {
  en: {
    badge: 'NEW',
    headline: 'Free competitor benchmark on every quote',
    sub: 'Quote in 1 business day · Ships from Vilnius worldwide · ISO 9001 + CE',
  },
  ru: {
    badge: 'НОВОЕ',
    headline: 'Бесплатное сравнение с прайсом конкурента к каждой смете',
    sub: 'Расчёт за 1 рабочий день · Отгрузка из Вильнюса по миру · ISO 9001 + CE',
  },
} as const

const WHX_ANNOUNCEMENT = {
  en: {
    badge: 'WHX 2027',
    headline: "You're invited: WHX Dubai, 25–28 Jan 2027 · Stand S1.J77",
    projects: '3 projects · 1 stand',
    cta: 'Book a meeting',
  },
  ru: {
    badge: 'WHX 2027',
    headline: 'Приглашаем на WHX Dubai, 25–28 января 2027 · стенд S1.J77',
    projects: '3 проекта · 1 стенд',
    cta: 'Записаться на встречу',
  },
} as const

export function HeaderClient({ company, translations, language = 'en' }: HeaderClientProps) {
  const { data: session, status, update } = useSession() || {}
  const router = useRouter()
  const [searchQuery, setSearchQuery] = useState('')
  const [cartCount, setCartCount] = useState(0)
  const [sessionUpdated, setSessionUpdated] = useState(false)
  
  useEffect(() => {
    if (status === 'authenticated' && session?.user && !(session.user as any)?.role && !sessionUpdated) {
      update().then(() => setSessionUpdated(true)).catch(() => {})
    }
  }, [status, session, update, sessionUpdated])
  
  const isAdmin = status === 'authenticated' && session?.user && (session.user as any)?.role === 'admin'
  const [searchResults, setSearchResults] = useState<SearchResult[]>([])
  const [showDropdown, setShowDropdown] = useState(false)
  const [isSearching, setIsSearching] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const portalSource = company?.domain || 'adorisgroup.com'
  // Action labels collapse to icons until xl so the row (with the portal button) stays on one line.
  const actionLabelClass = 'sr-only xl:not-sr-only'
  // Russian labels are longer, so the portal button gets its text one breakpoint later.
  const portalWide = language === 'ru'
  const searchRef = useRef<HTMLDivElement>(null)
  const timeoutRef = useRef<NodeJS.Timeout>()

  // Get company data with defaults (neutral when no company matched for this domain)
  const companyName = company?.name || 'Shop'
  const companyEmail = company?.email || ''
  const companyPhone = company?.phone || ''
  const companyAddress = company?.address || ''
  const companyLogo = normalizeLogoUrl(company?.logo)

  useEffect(() => {
    // Update cart count from localStorage
    const updateCartCount = () => {
      const cart = JSON.parse(localStorage?.getItem?.('cart') || '[]')
      // Count total quantity of all items, not just number of items
      const totalQuantity = cart?.reduce?.((sum: number, item: any) => sum + (item?.quantity || 0), 0) || 0
      setCartCount(totalQuantity)
    }
    updateCartCount()

    // Listen for cart updates
    window?.addEventListener?.('cartUpdated', updateCartCount)
    return () => window?.removeEventListener?.('cartUpdated', updateCartCount)
  }, [])

  // Click outside to close dropdown
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setShowDropdown(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Debounced search
  useEffect(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current)
    }

    if (searchQuery.length < 2) {
      setSearchResults([])
      setShowDropdown(false)
      return
    }

    setIsSearching(true)

    timeoutRef.current = setTimeout(async () => {
      try {
        const response = await fetch(`/api/products/search?q=${encodeURIComponent(searchQuery)}`)
        if (response.ok) {
          const results = await response.json()
          setSearchResults(results)
          setShowDropdown(results.length > 0)
        }
      } catch (error) {
        console.error('Search error:', error)
      } finally {
        setIsSearching(false)
      }
    }, 300)

    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current)
      }
    }
  }, [searchQuery])

  const handleSearch = (e: React.FormEvent) => {
    e?.preventDefault?.()
    if (searchQuery?.trim()) {
      setShowDropdown(false)
      router?.push?.(`/products?search=${encodeURIComponent(searchQuery?.trim() || '')}`)
    }
  }

  const handleResultClick = (product: SearchResult) => {
    setShowDropdown(false)
    setSearchQuery('')
    router.push(getProductUrl(product))
  }

  return (
    <header 
      className="border-b border-neutral-200 sticky top-0 z-50 shadow-sm"
      style={{ backgroundColor: 'var(--company-secondary)' }}
    >
      {/* ─── Announcement Bar ──────────────────────────────────────────
          Replaces the old utility strip (which used to show empty
          email/phone placeholders). Now: bright gradient ribbon with a
          short marketing line + contextual CTA pointing at /bulk-order.
          Visible on all screens because it's the strongest above-the-fold
          attention hook the page has. */}
      {(() => {
        const whx = showsWhx(company?.domain) ? WHX_ANNOUNCEMENT[language] || WHX_ANNOUNCEMENT.en : null
        const a = ANNOUNCEMENT[language] || ANNOUNCEMENT.en
        return (
          <div
            className="relative text-white"
            style={{
              background: 'var(--brand-grad)',
              boxShadow: 'inset 0 -1px 0 rgba(255,255,255,0.12)',
            }}
          >
            {/* Soft accent shimmer on the right side — purely decorative,
                gives the bar a touch of life without being noisy. */}
            <div
              aria-hidden
              className="pointer-events-none absolute inset-y-0 right-0 hidden w-1/3 md:block"
              style={{
                background:
                  'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.10) 60%, rgba(255,255,255,0.18) 100%)',
              }}
            />
            <div className="relative container mx-auto px-4 sm:px-6">
              <div className="flex flex-col items-center gap-1.5 py-2 text-center sm:flex-row sm:justify-center sm:gap-3 sm:text-left md:justify-between md:py-2.5">
                {/* Headline + sub + badge */}
                <div className="flex min-w-0 items-center justify-center gap-2.5 md:justify-start">
                  <span
                    className="font-mono-brand inline-flex h-5 items-center rounded-full px-2 text-[10px] font-bold tracking-wider"
                    style={{
                      background: 'rgba(255,255,255,0.22)',
                      color: '#ffffff',
                      letterSpacing: '0.12em',
                    }}
                  >
                    {(whx || a).badge}
                  </span>
                  <span className="text-[13px] font-semibold leading-tight sm:text-sm">
                    {(whx || a).headline}
                  </span>
                  {whx ? (
                    <span
                      className={`hidden flex-shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3 py-0.5 text-[12px] font-bold shadow-md ${language === 'ru' ? 'xl:inline-flex' : 'lg:inline-flex'}`}
                      style={{ background: '#F6CE32', color: '#0B1B22' }}
                    >
                      {whx.projects}
                      <span className="font-semibold opacity-80">IVD GROUP · iLabU · MedNAIS</span>
                    </span>
                  ) : (
                    <span className={`hidden text-[12px] text-white/75 ${language === 'ru' ? '2xl:inline' : 'lg:inline'}`}>
                      · {a.sub}
                    </span>
                  )}
                </div>

                {/* Right side — CTA + optional contact */}
                <div className="flex items-center gap-3 sm:gap-4">
                  {!whx && companyEmail && (
                    <a
                      href={`mailto:${companyEmail}`}
                      className="hidden items-center gap-1.5 text-[12px] text-white/85 transition-colors hover:text-white xl:inline-flex"
                    >
                      <span aria-hidden>✉</span>
                      <span className="font-mono-brand">{companyEmail}</span>
                    </a>
                  )}
                  {!whx && companyPhone && (
                    <a
                      href={`tel:${companyPhone.replace(/[^+\d]/g, '')}`}
                      className="hidden items-center gap-1.5 text-[12px] text-white/85 transition-colors hover:text-white xl:inline-flex"
                    >
                      <span aria-hidden>☎</span>
                      <span className="font-mono-brand">{companyPhone}</span>
                    </a>
                  )}
                  {whx ? (
                    // Full page load on purpose: whx-popup.js reads ?whx=book only when it starts.
                    <a
                      href="?whx=book"
                      className="group inline-flex flex-shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-3.5 py-1 text-[12px] font-semibold shadow-sm transition-all hover:shadow-md"
                      style={{ color: 'var(--brand-1)' }}
                    >
                      {whx.cta}
                      <span aria-hidden className="transition-transform group-hover:translate-x-0.5">
                        →
                      </span>
                    </a>
                  ) : (
                    <Link
                      href="/bulk-order#bulk-form"
                      className="group inline-flex flex-shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-3.5 py-1 text-[12px] font-semibold shadow-sm transition-all hover:shadow-md"
                      style={{ color: 'var(--brand-1)' }}
                    >
                      {translations.bulkOrder}
                      <span
                        aria-hidden
                        className="transition-transform group-hover:translate-x-0.5"
                      >
                        →
                      </span>
                    </Link>
                  )}
                </div>
              </div>
            </div>
          </div>
        )
      })()}

      {/* Main Header */}
      <div className="container mx-auto px-4 sm:px-6 py-3 sm:py-4" style={{ color: 'var(--company-primary)' }}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          {/* Mobile Menu Button and Logo */}
          <div className="flex items-center justify-between sm:justify-start gap-3">
            {/* Mobile Menu Button - Only on Mobile */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="sm:hidden flex items-center justify-center w-10 h-10 rounded-lg hover:bg-neutral-100 transition-colors"
              aria-label="Toggle menu"
            >
              {mobileMenuOpen ? (
                <X className="w-6 h-6" style={{ color: 'var(--company-primary)' }} />
              ) : (
                <Menu className="w-6 h-6" style={{ color: 'var(--company-primary)' }} />
              )}
            </button>
            
            {/* Logo - Smaller on Mobile */}
            <Link href="/" className="flex items-center gap-3 group flex-shrink-0" onClick={() => setMobileMenuOpen(false)}>
              <div className="relative w-32 h-8 sm:w-40 sm:h-10 lg:w-48 lg:h-12">
                <Image
                  src={companyLogo}
                  alt={companyName}
                  fill
                  className="object-contain group-hover:scale-105 transition-transform"
                  priority
                />
              </div>
            </Link>
          </div>

          {/* Search Bar with Autocomplete */}
          <div ref={searchRef} className="flex-1 w-full sm:max-w-md lg:max-w-2xl relative order-3 sm:order-2">
            <form onSubmit={handleSearch}>
              <div className="relative">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e?.target?.value || '')}
                  onFocus={() => {
                    if (searchResults.length > 0) {
                      setShowDropdown(true)
                    }
                  }}
                  placeholder={translations.search}
                  className="w-full px-3 py-2 sm:py-3 pl-10 sm:pl-12 pr-20 sm:pr-24 text-sm sm:text-base border-2 border-neutral-200 rounded-lg focus:outline-none focus:ring-2 sm:focus:ring-4 transition-all"
                  style={{
                    '--focus-border': 'var(--company-primary)',
                    '--focus-ring': 'var(--company-primary)',
                  } as React.CSSProperties & Record<string, string>}
                  onFocus={(e) => {
                    const primaryColor = getComputedStyle(document.documentElement).getPropertyValue('--company-primary').trim() || '#333333'
                    e.currentTarget.style.borderColor = primaryColor
                    e.currentTarget.style.boxShadow = `0 0 0 2px ${primaryColor}1a`
                  }}
                  onBlur={(e) => {
                    e.currentTarget.style.borderColor = ''
                    e.currentTarget.style.boxShadow = ''
                  }}
                />
                <Search className="absolute left-3 sm:left-4 top-1/2 -translate-y-1/2 text-neutral-400 w-4 h-4 sm:w-5 sm:h-5" />
                {isSearching ? (
                  <div className="absolute right-2 top-1/2 -translate-y-1/2">
                    <div 
                      className="w-4 h-4 sm:w-5 sm:h-5 border-2 border-t-transparent rounded-full animate-spin" 
                      style={{ borderColor: 'var(--company-accent)', borderTopColor: 'transparent' }}
                    />
                  </div>
                ) : (
                  <button
                    type="submit"
                    className="absolute right-1 sm:right-2 top-1/2 -translate-y-1/2 text-white px-3 sm:px-6 py-1.5 sm:py-2 rounded-md font-medium text-xs sm:text-sm transition-all hover:brightness-90"
                    style={{ backgroundColor: 'var(--company-accent)' }}
                  >
                    {translations.search}
                  </button>
                )}
              </div>
            </form>

            {/* Autocomplete Dropdown */}
            {showDropdown && searchResults.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-neutral-200 rounded-lg shadow-xl max-h-80 sm:max-h-96 overflow-y-auto z-50">
                {searchResults.map((product) => (
                  <button
                    key={product.id}
                    onClick={() => handleResultClick(product)}
                    className="w-full flex items-center gap-2 sm:gap-4 p-2 sm:p-3 hover:bg-neutral-50 transition-colors border-b border-neutral-100 last:border-b-0 text-left"
                  >
                    <div className="relative w-12 h-12 sm:w-16 sm:h-16 flex-shrink-0 bg-neutral-100 rounded-lg overflow-hidden">
                      {product.imageUrl ? (
                        <Image
                          src={product.imageUrl}
                          alt={product.name}
                          fill
                          className="object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-neutral-400">
                          <Package className="w-6 h-6 sm:w-8 sm:h-8" />
                        </div>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-[#000000] truncate text-sm sm:text-base">{product.name}</div>
                      <div className="text-xs sm:text-sm text-neutral-600 flex items-center gap-1 sm:gap-2 mt-1">
                        <span className="font-mono-brand bg-neutral-100 px-1.5 sm:px-2 py-0.5 rounded text-xs font-semibold">
                          {product.sku}
                        </span>
                        {product.manufacturer && (
                          <span className="text-xs truncate">{product.manufacturer.name}</span>
                        )}
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <div className="font-mono-brand font-bold text-sm sm:text-base" style={{ color: 'var(--company-primary)' }}>
                        €{Number(product.price || 0).toFixed(2)}
                      </div>
                      {Number(product.price) > 0 && product.priceToConfirm && <PriceToConfirm language={language} compact />}
                      <div className="text-xs text-neutral-500 hidden sm:block">excl. VAT</div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Actions - Compact on Mobile */}
          <div className="flex items-center gap-2 sm:gap-3 lg:gap-4 order-2 sm:order-3">
            <Link
              href="/products"
              className="flex items-center gap-1 sm:gap-2 text-neutral-700 hover:text-[#666666] font-medium transition-colors text-xs sm:text-sm lg:text-base"
            >
              <Package className="w-4 h-4 sm:w-5 sm:h-5" />
              <span className={actionLabelClass}>{translations.catalog}</span>
            </Link>

            {/* 1-Click Quote — the main buyer action, so it gets the filled accent button. */}
            <Link
              href="/bulk-order#bulk-form"
              className="inline-flex flex-shrink-0 items-center justify-center gap-2 h-11 min-w-[44px] px-2.5 xl:px-4 rounded-xl text-white text-sm font-semibold whitespace-nowrap transition-all hover:brightness-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-neutral-900"
              style={{ backgroundColor: 'var(--company-accent)' }}
            >
              <Zap aria-hidden="true" className="w-4 h-4 sm:w-5 sm:h-5 flex-shrink-0" />
              <span className="sr-only xl:not-sr-only">{translations.bulkOrder}</span>
            </Link>

            {/* Icon-only until xl (2xl for ru): below that the header has no room for the label. */}
            <PortalLink
              href={portalUrl('/', 'header', portalSource)}
              newTabLabel={translations.opensInNewTab}
              iconClassName={`hidden h-3 w-3 flex-shrink-0 ${portalWide ? '2xl:block' : 'xl:block'}`}
              className={`inline-flex flex-shrink-0 items-center justify-center gap-2 h-11 min-w-[44px] px-2.5 ${portalWide ? '2xl:px-4' : 'xl:px-4'} rounded-xl border border-neutral-300 text-neutral-800 text-sm font-semibold whitespace-nowrap transition-colors hover:border-neutral-500 hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-neutral-900`}
            >
              <Store aria-hidden="true" className="w-4 h-4 sm:w-5 sm:h-5 flex-shrink-0" />
              <span className={portalWide ? 'sr-only 2xl:not-sr-only' : 'sr-only xl:not-sr-only'}>{translations.supplierPortal}</span>
            </PortalLink>

            {/* Company Dropdown Menu */}
            <DropdownMenu>
              <DropdownMenuTrigger className="flex items-center gap-1 sm:gap-2 text-neutral-700 hover:text-[#666666] font-medium transition-colors outline-none text-xs sm:text-sm lg:text-base">
                <Building2 className="w-4 h-4 sm:w-5 sm:h-5" />
                <span className={actionLabelClass}>{translations.company}</span>
                <ChevronDown className="w-3 h-3 sm:w-4 sm:h-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48 sm:w-56">
                <DropdownMenuItem asChild>
                  <Link href="/company/about" className="flex items-center gap-2 cursor-pointer">
                    <Building2 className="w-4 h-4" />
                    <span>{translations.about}</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/supplier" className="flex items-center gap-2 cursor-pointer">
                    <Handshake className="w-4 h-4" />
                    <span>{translations.supplier}</span>
                  </Link>
                </DropdownMenuItem>
                {company?.language !== 'ru' && (
                  <>
                    <DropdownMenuItem asChild>
                      <Link href="/company/team" className="flex items-center gap-2 cursor-pointer">
                        <User className="w-4 h-4" />
                        <span>{translations.team}</span>
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link href="/exhibitions" className="flex items-center gap-2 cursor-pointer">
                        <Calendar className="w-4 h-4" />
                        <span>{translations.exhibitions}</span>
                      </Link>
                    </DropdownMenuItem>
                  </>
                )}
                <DropdownMenuItem asChild>
                  <Link href="/terms" className="flex items-center gap-2 cursor-pointer">
                    <FileText className="w-4 h-4" />
                    <span>{translations.terms}</span>
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/faq" className="flex items-center gap-2 cursor-pointer">
                    <HelpCircle className="w-4 h-4" />
                    <span>{translations.faq}</span>
                  </Link>
                </DropdownMenuItem>
                {company?.language !== 'ru' && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild>
                      <a href="https://mednais.com" target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 cursor-pointer">
                        <Package className="w-4 h-4" />
                        <span>MedNAIS™</span>
                        <ExternalLink className="w-3 h-3 ml-auto" />
                      </a>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <a href="https://ilabu.io" target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 cursor-pointer">
                        <Package className="w-4 h-4" />
                        <span>iLabU™</span>
                        <ExternalLink className="w-3 h-3 ml-auto" />
                      </a>
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Cart Icon - Always visible */}
            <Link
              href="/cart"
              className="flex items-center gap-1 sm:gap-2 text-neutral-700 hover:text-[#333333] font-medium transition-colors relative text-xs sm:text-sm lg:text-base"
            >
              <div className="relative">
                <ShoppingCart className="w-4 h-4 sm:w-5 sm:h-5" />
                {cartCount > 0 && (
                  <span 
                    className="absolute -top-2 -right-2 text-white text-[10px] sm:text-xs font-bold rounded-full w-4 h-4 sm:w-5 sm:h-5 flex items-center justify-center"
                    style={{ backgroundColor: 'var(--company-accent)' }}
                  >
                    {cartCount > 99 ? '99+' : cartCount}
                  </span>
                )}
              </div>
              <span className={actionLabelClass}>{translations.cart}</span>
            </Link>

            {/* My Account Dropdown Menu */}
            {status === 'authenticated' && session?.user ? (
              <>
                <DropdownMenu>
                  <DropdownMenuTrigger className="flex items-center gap-1 sm:gap-2 text-neutral-700 hover:text-[#333333] font-medium transition-colors outline-none text-xs sm:text-sm lg:text-base">
                    <User className="w-4 h-4 sm:w-5 sm:h-5" />
                    <span className={actionLabelClass}>{translations.account}</span>
                    <ChevronDown className="w-3 h-3 sm:w-4 sm:h-4" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48 sm:w-56">
                    <DropdownMenuItem asChild>
                      <Link href="/bulk-order" className="flex items-center gap-2 cursor-pointer">
                        <Zap className="w-4 h-4" />
                        <span>{translations.bulkOrder}</span>
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link href="/cart" className="flex items-center gap-2 cursor-pointer relative">
                        <ShoppingCart className="w-4 h-4" />
                        <span>{translations.cart}</span>
                        {cartCount > 0 && (
                          <span 
                            className="ml-auto text-white text-xs font-bold rounded-full w-5 h-5 flex items-center justify-center"
                            style={{ backgroundColor: 'var(--company-accent)' }}
                          >
                            {cartCount}
                          </span>
                        )}
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild>
                      <Link href="/account" className="flex items-center gap-2 cursor-pointer">
                        <User className="w-4 h-4" />
                        <span>{translations.account}</span>
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <a
                        href="/api/products/export-pricelist"
                        download
                        className="flex items-center gap-2 cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                        <span>PriceList Download</span>
                      </a>
                    </DropdownMenuItem>
                    {(session?.user as any)?.role === 'admin' && (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem asChild>
                          <Link href="/admin" className="flex items-center gap-2 cursor-pointer text-[#000000] font-semibold">
                            <User className="w-4 h-4" />
                            <span>{translations.admin}</span>
                          </Link>
                        </DropdownMenuItem>
                      </>
                    )}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() => signOut()}
                      className="flex items-center gap-2 cursor-pointer text-red-600 focus:text-red-600"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>{translations.logout}</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            ) : (
              <Link
                href="/auth/login"
                className="flex items-center gap-1 sm:gap-2 text-neutral-700 hover:text-[#333333] font-medium transition-colors text-xs sm:text-sm lg:text-base"
              >
                <User className="w-4 h-4 sm:w-5 sm:h-5" />
                <span className={actionLabelClass}>{translations.login}</span>
              </Link>
            )}
          </div>
        </div>

        {/* Mobile Menu - Only visible on mobile when open */}
        {mobileMenuOpen && (
          <div className="sm:hidden mt-4 pb-4 border-t border-neutral-200">
            <nav className="flex flex-col gap-1 pt-4">
              <Link
                href="/bulk-order#bulk-form"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-3 px-4 py-3 rounded-lg text-white font-semibold transition-all hover:brightness-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-neutral-900"
                style={{ backgroundColor: 'var(--company-accent)' }}
              >
                <Zap aria-hidden="true" className="w-5 h-5" />
                <span>{translations.bulkOrder}</span>
              </Link>
              <PortalLink
                href={portalUrl('/', 'header_mobile', portalSource)}
                newTabLabel={translations.opensInNewTab}
                iconClassName="w-3 h-3 ml-auto"
                onClick={() => setMobileMenuOpen(false)}
                className="mt-1 flex items-center gap-3 px-4 py-3 rounded-lg border border-neutral-300 text-neutral-800 font-semibold transition-colors hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-neutral-900"
              >
                <Store aria-hidden="true" className="w-5 h-5" />
                <span>{translations.supplierPortal}</span>
              </PortalLink>
              <div className="my-2 border-t border-neutral-200" />
              {/* Main Navigation */}
              <Link
                href="/products"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-neutral-100 transition-colors text-neutral-700 font-medium"
              >
                <Package className="w-5 h-5" />
                <span>{translations.catalog}</span>
              </Link>

              <Link
                href="/supplier"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-neutral-100 transition-colors text-neutral-700 font-medium"
              >
                <Handshake className="w-5 h-5" />
                <span>{translations.supplier}</span>
              </Link>

              <Link
                href="/company/about"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-neutral-100 transition-colors text-neutral-700 font-medium"
              >
                <Building2 className="w-5 h-5" />
                <span>{translations.about}</span>
              </Link>

              {company?.language !== 'ru' && (
                <>
                  <Link
                    href="/company/team"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-neutral-100 transition-colors text-neutral-700 font-medium"
                  >
                    <User className="w-5 h-5" />
                    <span>{translations.team}</span>
                  </Link>

                  <Link
                    href="/exhibitions"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-neutral-100 transition-colors text-neutral-700 font-medium"
                  >
                    <Calendar className="w-5 h-5" />
                    <span>{translations.exhibitions}</span>
                  </Link>
                </>
              )}

              <Link
                href="/terms"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-neutral-100 transition-colors text-neutral-700 font-medium"
              >
                <FileText className="w-5 h-5" />
                <span>{translations.terms}</span>
              </Link>

              <Link
                href="/faq"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-neutral-100 transition-colors text-neutral-700 font-medium"
              >
                <HelpCircle className="w-5 h-5" />
                <span>{translations.faq}</span>
              </Link>

              <Link
                href="/cart"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-neutral-100 transition-colors text-neutral-700 font-medium relative"
              >
                <ShoppingCart className="w-5 h-5" />
                <span>{translations.cart}</span>
                {cartCount > 0 && (
                  <span 
                    className="ml-auto text-white text-xs font-bold rounded-full w-5 h-5 flex items-center justify-center"
                    style={{ backgroundColor: 'var(--company-accent)' }}
                  >
                    {cartCount > 99 ? '99+' : cartCount}
                  </span>
                )}
              </Link>

              {/* User Account Section */}
              {status === 'authenticated' && session?.user ? (
                <>
                  <div className="border-t border-neutral-200 my-2"></div>
                  <Link
                    href="/account"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-neutral-100 transition-colors text-neutral-700 font-medium"
                  >
                    <User className="w-5 h-5" />
                    <span>{translations.account}</span>
                  </Link>
                  {(session?.user as any)?.role === 'admin' && (
                    <Link
                      href="/admin"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-neutral-100 transition-colors text-neutral-700 font-medium"
                    >
                      <User className="w-5 h-5" />
                      <span>{translations.admin}</span>
                    </Link>
                  )}
                  <div className="border-t border-neutral-200 my-2"></div>
                  <button
                    onClick={() => {
                      setMobileMenuOpen(false)
                      signOut()
                    }}
                    className="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-red-50 transition-colors text-red-600 font-medium text-left"
                  >
                    <LogOut className="w-5 h-5" />
                    <span>{translations.logout}</span>
                  </button>
                </>
              ) : (
                <>
                  <div className="border-t border-neutral-200 my-2"></div>
                  <Link
                    href="/auth/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-neutral-100 transition-colors text-neutral-700 font-medium"
                  >
                    <User className="w-5 h-5" />
                    <span>{translations.login}</span>
                  </Link>
                </>
              )}

              {/* External Links */}
              {company?.language !== 'ru' && (
                <>
                  <div className="border-t border-neutral-200 my-2"></div>
                  <a
                    href="https://mednais.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-neutral-100 transition-colors text-neutral-700 font-medium"
                  >
                    <Package className="w-5 h-5" />
                    <span>MedNAIS™</span>
                    <ExternalLink className="w-4 h-4 ml-auto" />
                  </a>
                  <a
                    href="https://ilabu.io"
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-3 px-4 py-3 rounded-lg hover:bg-neutral-100 transition-colors text-neutral-700 font-medium"
                  >
                    <Package className="w-5 h-5" />
                    <span>iLabU™</span>
                    <ExternalLink className="w-4 h-4 ml-auto" />
                  </a>
                </>
              )}
            </nav>
          </div>
        )}
      </div>
    </header>
  )
}

