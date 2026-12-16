import type { Metadata } from 'next'
import Script from 'next/script'
import { Inter } from 'next/font/google'
import { GeistSans } from 'geist/font/sans'
import { GeistMono } from 'geist/font/mono'
import './globals.css'
import { Providers } from '@/components/providers'
import { ColorSync } from '@/components/color-sync'
import { HreflangTags } from '@/components/hreflang'
import { AnalyticsHead } from '@/components/analytics-head'
import { getServerCompany } from '@/lib/server-company'
import { normalizeLogoUrl } from '@/lib/logo-url'
import { getBaseUrl } from '@/lib/get-base-url'
import { isVienaShop } from '@/lib/tenant'
import { VienaCookieConsent } from '@/components/viena-consent'

/** WHX Dubai 2027 invitation popup (IVD GROUP stand); the script switches itself off after the show. */
const WHX_POPUP_DOMAINS = new Set(['adorisgroup.com', 'ivdgroup.eu', 'shop.samplify.org', 'ivd.by'])

const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' })

// ISR: Revalidate every 5 minutes (300 seconds) for better performance
export const revalidate = 300

export async function generateMetadata(): Promise<Metadata> {
  const company = await getServerCompany()
  const logo = company?.logo ? normalizeLogoUrl(company.logo) : '/logo.png'
  const baseUrl = await getBaseUrl()
  const fullLogoUrl = logo.startsWith('http') ? logo : `${baseUrl}${logo}`
  const companyName = company?.name || process.env.SITE_NAME || 'Shop'
  const description = company?.language === 'ru'
    ? 'Профессиональное B2B медицинское и лабораторное оборудование и расходные материалы. Высококачественные анализаторы, реагенты и лабораторные расходные материалы от ведущих производителей.'
    : 'Professional B2B medical laboratory equipment and supplies. High-quality analyzers, reagents, and laboratory consumables from leading manufacturers.'
  
  return {
    title: {
      default: companyName,
      template: `%s | ${companyName}`,
    },
    description,
    keywords: [
      'medical equipment',
      'laboratory equipment',
      'laboratory supplies',
      'medical analyzers',
      'laboratory reagents',
      'B2B medical supplies',
      'clinical laboratory equipment',
      'diagnostic equipment',
      company?.language === 'ru' ? 'медицинское оборудование' : '',
      company?.language === 'ru' ? 'лабораторное оборудование' : '',
    ].filter(Boolean),
    metadataBase: new URL(baseUrl),
    // Do NOT set a default homepage canonical here — missing/child pages
    // (e.g. soft-404 product URLs) would inherit it. Each page that should
    // be indexed must set its own alternates.canonical.
    alternates: {
      languages: {
        'en': baseUrl,
        'ru': baseUrl,
        'x-default': baseUrl,
      },
    },
    icons: {
      icon: fullLogoUrl,
      shortcut: fullLogoUrl,
      apple: fullLogoUrl,
    },
    openGraph: {
      type: 'website',
      locale: company?.language === 'ru' ? 'ru_RU' : 'en_US',
      url: baseUrl,
      siteName: companyName,
      title: companyName,
      description,
      images: [
        {
          url: fullLogoUrl,
          width: 1200,
          height: 630,
          alt: companyName,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: companyName,
      description,
      images: [fullLogoUrl],
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-video-preview': -1,
        'max-image-preview': 'large',
        'max-snippet': -1,
      },
    },
    verification: {
      // Add Google Search Console verification if available
      // google: 'your-verification-code',
    },
  }
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const company = await getServerCompany()
  
  // Get company colors - use actual values from DB, fallback to defaults only if null/undefined
  // Important: Empty string should be treated as valid value, only null/undefined use defaults
  // Using nullish coalescing (??) ensures we only use defaults when value is null or undefined
  const primaryColor = (company?.primaryColor != null && company.primaryColor !== '') 
    ? company.primaryColor 
    : '#333333'
  const secondaryColor = (company?.secondaryColor != null && company.secondaryColor !== '') 
    ? company.secondaryColor 
    : '#ffffff'
  const accentColor = (company?.accentColor != null && company.accentColor !== '') 
    ? company.accentColor 
    : '#000000'
  const logo = company?.logo ? normalizeLogoUrl(company.logo) : null

  return (
    <html 
      lang={company?.language || 'en'} 
      suppressHydrationWarning
      className={`${inter.variable} ${GeistSans.variable} ${GeistMono.variable}`}
      style={{
        '--company-primary': primaryColor,
        '--company-secondary': secondaryColor,
        '--company-accent': accentColor,
        '--brand-1': primaryColor,
        '--brand-2': accentColor,
      } as React.CSSProperties & Record<string, string>}
      data-company-logo={logo || undefined}
    >
      <head>
        {/* Preload hero LCP image — the lab photograph used as the
            full-width background of the search hero. */}
        <link
          rel="preload"
          as="image"
          href="/hero/lab-bg.jpg"
          fetchPriority="high"
        />
        <HreflangTags />
      </head>
      <body className={inter.className} suppressHydrationWarning>
        <ColorSync />
        {isVienaShop(company) ? (
          <VienaCookieConsent
            googleAnalyticsId={company?.googleAnalyticsId}
            yandexMetrikaId={company?.yandexMetrikaId}
          />
        ) : (
          <AnalyticsHead company={company} />
        )}
        <Providers>{children}</Providers>
        {company?.domain && WHX_POPUP_DOMAINS.has(company.domain) && (
          <Script src="/whx-popup.js" strategy="afterInteractive" data-project="ivd" data-endpoint="/api/whx-invite" />
        )}
      </body>
    </html>
  )
}
