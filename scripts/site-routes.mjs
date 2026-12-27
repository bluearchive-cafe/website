import {
  defaultDescription,
  staticRoutes
} from '../src/shared/site-routes.mjs'
import { buildArticleSeo } from '../src/shared/seo.mjs'

export { staticRoutes }

// 路径 → 绝对 URL:与浏览器端 src/utils/seo.ts 共用同一实现。
export { buildRouteUrl as getRouteUrl } from '../src/shared/seo.mjs'

/**
 * @param {import('./news-entries.mjs').NewsEntry[]} newsEntries
 */
export async function getSitemapRoutes(newsEntries) {
  const newsRoutes = newsEntries.map((article) => {
    const seo = buildArticleSeo(article)

    return {
      path: `/news/${article.slug}`,
      ...seo,
      author: article.author,
      category: article.category,
      wordCount: article.wordCount,
      slug: article.slug,
      summary: article.summary,
      publishedAtTimestamp: article.publishedAtTimestamp,
      publishedAtDateTime: article.publishedAtDateTime,
      changefreq: 'monthly',
      priority: '0.6',
      lastmod: formatLastmod(article.publishedAt)
    }
  })

  const latestNewsLastmod = newsRoutes
    .map((route) => route.lastmod)
    .filter((value) => typeof value === 'string')
    .sort()
    .at(-1)

  const staticSitemapRoutes = staticRoutes.map((route) => ({
    ...route,
    description: route.description || defaultDescription,
    ...(latestNewsLastmod && (route.name === 'home' || route.name === 'news')
      ? { lastmod: latestNewsLastmod }
      : {})
  }))

  return [...staticSitemapRoutes, ...newsRoutes]
}

/**
 * @param {string} value
 * @returns {string | undefined}
 */
function formatLastmod(value) {
  if (!value) {
    return undefined
  }

  const match = value.match(/^\d{4}-\d{2}-\d{2}/)

  return match?.[0]
}
