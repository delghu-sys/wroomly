import type { Metadata } from 'next'
import { Syne } from 'next/font/google'
import './globals.css'
import { Toaster } from '@/components/ui/sonner'
import { Analytics } from '@vercel/analytics/next'
import { JsonLd, siteJsonLd } from '@/components/seo/JsonLd'

// The body/UI font is Satoshi, served from Fontshare (it is not on Google
// Fonts, so next/font/google can't load it). The <link> lives in <head> below
// and the family itself is declared once, as --font-body in globals.css.
const display = Syne({
  variable: '--font-display',
  subsets: ['latin'],
  display: 'swap',
})

// Set the canonical origin for all metadata URLs (og:image, twitter:image,
// canonical, etc.). Allows per-page metadata to use relative paths like
// `/og-default.png` and have them resolved correctly in social cards.
// SEO: the homepage title leads with the brand ("Wroomly: ...") because
// Google's spelling correction maps the bare query "wroomly" to the
// established "Vroomly"; a title that opens with the exact brand word is the
// strongest on-page signal that the query is intentional. Deep pages keep the
// intent keywords first and carry the brand in the " | Wroomly" template.
export const metadata: Metadata = {
  metadataBase: new URL('https://wroomly.app'),
  title: {
    default: 'Wroomly: University of Michigan Sublets in Ann Arbor',
    template: '%s | Wroomly',
  },
  description:
    'University of Michigan student sublets in Ann Arbor. Verified UMich students carry a blue check. Find a sublet near campus or list your place free.',
  keywords: [
    'University of Michigan sublet',
    'UMich sublet',
    'U of M sublet',
    'Ann Arbor sublet',
    'Ann Arbor summer sublet',
    'sublease Ann Arbor',
    'University of Michigan student housing',
    'Ann Arbor student housing',
  ],
  // No default canonical here on purpose: a site-wide `canonical: '/'` is
  // inherited by every page that does not set its own, and tells Google those
  // pages are copies of the homepage. Each indexable page sets its own.
  // Google Search Console domain/URL-prefix verification. Renders as
  // <meta name="google-site-verification" content="…"> in <head>.
  verification: {
    google: 'pWJX73rXPY1_5JM6qjWQq1YT7trlQibJCNcvkJQB1ks',
  },
  // /og-default.png is the designed 1200x630 share card in /public, rendered
  // from the Wroomly OG canvas artboard in Syne + Satoshi (the site's own
  // faces). Static on purpose: the design uses radial gradients and oklch(),
  // which next/og's Satori renderer mangles.
  openGraph: {
    title: 'Wroomly · University of Michigan Sublets in Ann Arbor',
    description:
      'UMich student sublets in Ann Arbor. Verified students carry a blue check. Free to list.',
    type: 'website',
    siteName: 'Wroomly',
    locale: 'en_US',
    images: [
      {
        url: '/og-default.png',
        width: 1200,
        height: 630,
        alt: 'Wroomly · University of Michigan student sublets in Ann Arbor',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Wroomly · University of Michigan Sublets in Ann Arbor',
    description:
      'UMich student sublets in Ann Arbor. Verified students carry a blue check. Free to list.',
    images: ['/og-default.png'],
  },
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html
      lang="en"
      className={`${display.variable} h-full antialiased`}
      // The auth hint script below sets data-auth before React hydrates.
      suppressHydrationWarning
    >
      <head>
        {/* Auth hint: cached pages are the same for everyone, so the header
            arrives a moment after the page. Before first paint, mark whether a
            Supabase session cookie exists, so the waiting header can show the
            right thing (see .auth-hint-* in globals.css). It only reads whether
            the cookie is there; the real check still happens on the server. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(/(?:^|;\\s*)sb-[^=]*-auth-token/.test(document.cookie))document.documentElement.dataset.auth='in'}catch(e){}`,
          }}
        />
        <link rel="preconnect" href="https://api.fontshare.com" />
        <link rel="preconnect" href="https://cdn.fontshare.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://api.fontshare.com/v2/css?f[]=satoshi@400,500,700&display=swap"
        />
      </head>
      <body className="min-h-full flex flex-col bg-background text-foreground">
        <JsonLd data={siteJsonLd()} />
        {children}
        <Toaster position="top-right" richColors />
        {/* Cookieless pageview counts (traffic by page/referrer). Product
            funnel metrics come from the DB via `npm run metrics`, not from
            here. Requires Analytics enabled once in the Vercel dashboard.
            Rendered only on Vercel builds: locally /_vercel/insights/* does
            not exist, so the script 404s into console noise that breaks the
            "loads cleanly" smoke suite. */}
        {process.env.VERCEL ? <Analytics /> : null}
      </body>
    </html>
  )
}
