import React from 'react';
import { Helmet } from 'react-helmet';
import { useLocation } from 'react-router-dom';
import { BRAND_OG_IMAGE } from '../helpers/brandAssets';

const DEFAULT_IMAGE_URL = BRAND_OG_IMAGE;
const DEFAULT_IMAGE_ALT = "Testkart - India's marketplace for mock tests, courses and study notes";
const SITE_NAME = 'Testkart';
const SITE_ORIGIN = 'https://testkart.in';
const SITE_LOCALE = 'en_IN';
const TWITTER_HANDLE = '@testkart_in';

/**
 * Canonical and og:url must always point at the official domain, so we keep
 * only the path from whatever the page supplies (absolute or relative) and
 * re-anchor it to SITE_ORIGIN. Without this the tag echoes back whichever host
 * served the page — a preview/sandbox domain, www., or a legacy domain — and
 * splits indexing away from testkart.in.
 */
const toCanonicalUrl = (url: string | undefined, pathname: string): string => {
  try {
    const parsed = new URL(url ?? pathname, SITE_ORIGIN);
    return `${SITE_ORIGIN}${parsed.pathname}${parsed.search}`;
  } catch {
    return `${SITE_ORIGIN}${pathname}`;
  }
};

export interface SEOHeadProps {
  /** The title of the page, used for the <title> tag and social media previews. */
  title: string;
  /**
   * Appends " | Testkart" to the title. Defaults to true; pass false when the
   * title already names the brand and ends with its own suffix.
   */
  appendSiteName?: boolean;
  /** A brief description of the page, used for the meta description and social media previews. */
  description: string;
  /**
   * The URL of the image to use for social media previews. Defaults to the
   * Testkart share image. Pass null to send no og:image / twitter:image at all.
   */
  image?: string | null;
  /** Text description of the share image (og:image:alt / twitter:image:alt). Defaults to the brand image's alt when the default image is used. */
  imageAlt?: string;
  /** Twitter card layout. Use "summary" for square images such as avatars. */
  twitterCard?: 'summary' | 'summary_large_image';
  /**
   * The canonical URL of the page. Defaults to the current route. Only the
   * path is used — the origin is always https://testkart.in.
   */
  url?: string;
  /** The Open Graph type of the content. Defaults to "website". */
  type?: 'website' | 'article' | 'profile';
  /**
   * Set true to render `<meta name="robots" content="noindex,follow">`
   * instead of `index,follow`. Used by UGC detail pages (mock tests, study
   * notes, courses, bundles) whose indexability is computed server-side by
   * helpers/seoIndexability.tsx — thin/incomplete/unpublished content stays
   * crawlable (follow) but out of the index (noindex) until it clears the
   * quality bar. Defaults to false (index,follow), matching prior behavior
   * for every page that doesn't pass this prop.
   */
  noIndex?: boolean;
  /** Extra robots directives appended after index/noindex, e.g. "max-image-preview:large". */
  robotsExtra?: string;
  /** The <html lang> value. Defaults to "en". */
  lang?: string;
  /** Overrides the og:/twitter: title when it should differ from the <title>. */
  socialTitle?: string;
  /** Overrides the og:/twitter: description when it should differ from the meta description. */
  socialDescription?: string;
}

export const SEOHead: React.FC<SEOHeadProps> = ({
  title,
  appendSiteName = true,
  description,
  image = DEFAULT_IMAGE_URL,
  imageAlt,
  twitterCard = 'summary_large_image',
  url,
  type = 'website',
  noIndex = false,
  robotsExtra,
  lang = 'en',
  socialTitle,
  socialDescription,
}) => {
  const location = useLocation();

  const finalImage = image === null ? null : image.startsWith('data:') ? DEFAULT_IMAGE_URL : image;
  const finalImageAlt = imageAlt ?? (finalImage === DEFAULT_IMAGE_URL ? DEFAULT_IMAGE_ALT : undefined);

  // Construct the canonical URL from the current route if not provided. Always
  // re-anchored to the official domain — see toCanonicalUrl.
  const canonicalUrl = toCanonicalUrl(url, location.pathname);

  const alreadyBranded = title.trimEnd().endsWith(`| ${SITE_NAME}`);
  const fullTitle = appendSiteName && !alreadyBranded ? `${title} | ${SITE_NAME}` : title;
  const shareTitle = socialTitle ?? fullTitle;
  const shareDescription = socialDescription ?? description;
  const robots = `${noIndex ? 'noindex,follow' : 'index,follow'}${robotsExtra ? `,${robotsExtra}` : ''}`;

  return (
    <Helmet htmlAttributes={{ lang }}>
      {/* Standard SEO */}
      <title>{fullTitle}</title>
      <meta name="description" content={description} />
      <meta name="robots" content={robots} />
      <link rel="canonical" href={canonicalUrl} />

      {/* Open Graph (for Facebook, LinkedIn, etc.) */}
      <meta property="og:title" content={shareTitle} />
      <meta property="og:description" content={shareDescription} />
      {finalImage && <meta property="og:image" content={finalImage} />}
      {finalImage && finalImageAlt && <meta property="og:image:alt" content={finalImageAlt} />}
      <meta property="og:url" content={canonicalUrl} />
      <meta property="og:type" content={type} />
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:locale" content={SITE_LOCALE} />

      {/* Twitter Card */}
      <meta name="twitter:card" content={finalImage ? twitterCard : 'summary'} />
      <meta name="twitter:site" content={TWITTER_HANDLE} />
      <meta name="twitter:title" content={shareTitle} />
      <meta name="twitter:description" content={shareDescription} />
      {finalImage && <meta name="twitter:image" content={finalImage} />}
      {finalImage && finalImageAlt && <meta name="twitter:image:alt" content={finalImageAlt} />}
    </Helmet>
  );
};