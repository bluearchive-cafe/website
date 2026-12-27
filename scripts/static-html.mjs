import { JSDOM } from 'jsdom'

import {
  applySeoToDocument,
  buildArticleHeadline,
  buildRouteBreadcrumbs,
  buildRouteUrl,
  resolveRouteSeo
} from '../src/shared/seo.mjs'
import { staticRoutes } from '../src/shared/site-routes.mjs'

/**
 * @typedef {Omit<import('../src/shared/seo.mjs').SeoRouteInput, 'type'> & { path?: string, type?: 'website' }} WebsiteRoute
 * @typedef {import('../src/shared/seo.mjs').ArticleSchemaInput & import('../src/shared/seo.mjs').SeoRouteInput & { path: string, type: 'article' }} ArticleRoute
 * @typedef {WebsiteRoute | ArticleRoute} RenderRoute
 * @typedef {{ path: string, title: string, summary?: string, category?: string, publishedAtTimestamp?: number }} NoscriptNewsLink
 */

// 静态回退页的 SEO head 写入序列与浏览器端 src/utils/seo.ts 共用
// shared/seo.mjs 的 applySeoToDocument;本模块只负责构造 JSDOM Document
// 并按构建期需求(404、面包屑、站点级 JSON-LD、无 JS 语义回退)传入选项。
/**
 * @param {string} source
 * @param {RenderRoute} route
 * @param {{ notFound?: boolean, newsLinks?: NoscriptNewsLink[] }} [options]
 */
export function renderRouteHtml(source, route, { notFound = false, newsLinks = [] } = {}) {
  const dom = new JSDOM(source)
  const doc = dom.window.document
  const seo = resolveRouteSeo(route, { notFound })
  const routePath = route.path ?? '/'
  const breadcrumbs = notFound
    ? []
    : buildRouteBreadcrumbs(routePath, seo.title, { isArticle: route.type === 'article' })

  applySeoToDocument(doc, seo, {
    url: notFound ? '' : buildRouteUrl(routePath),
    article: route.type === 'article' ? route : null,
    breadcrumbs,
    siteSchemas: true
  })

  renderNoscriptFallback(doc, route, seo, { notFound, newsLinks })

  return dom.serialize()
}

/**
 * 为不执行 JavaScript 的爬虫与客户端注入基础语义结构(导航、h1、摘要与内链),
 * 避免 SPA 空壳阻断首轮收录,同时不影响启用 JS 时的正常首屏渲染。
 * @param {Document} doc
 * @param {RenderRoute} route
 * @param {import('../src/shared/seo.mjs').SeoInfo} seo
 * @param {{ notFound: boolean, newsLinks: NoscriptNewsLink[] }} options
 */
function renderNoscriptFallback(doc, route, seo, { notFound, newsLinks }) {
  doc.body.querySelector('noscript[data-seo-fallback]')?.remove()

  const noscript = doc.createElement('noscript')
  noscript.setAttribute('data-seo-fallback', '')

  const nav = doc.createElement('nav')
  nav.setAttribute('aria-label', '主导航')

  for (const item of staticRoutes) {
    const link = doc.createElement('a')
    link.setAttribute('href', item.path)
    link.textContent = item.label
    nav.append(link)
  }

  const main = doc.createElement('main')
  const heading = doc.createElement('h1')
  heading.textContent = buildArticleHeadline(seo.title)
  main.append(heading)

  const summary = doc.createElement('p')
  summary.textContent = seo.description
  main.append(summary)

  if (route.type === 'article') {
    const meta = doc.createElement('p')
    const metaParts = [route.author, route.category].filter(Boolean)

    if (metaParts.length > 0) {
      meta.append(`${metaParts.join(' / ')} `)
    }

    if (seo.publishedAt) {
      const time = doc.createElement('time')
      time.setAttribute('datetime', seo.publishedAt)
      time.textContent = route.publishedAt
      meta.append(time)
    }

    if (meta.childNodes.length > 0) {
      main.append(meta)
    }

    const backLink = doc.createElement('a')
    backLink.setAttribute('href', '/news')
    backLink.textContent = '返回新闻列表'
    main.append(backLink)

    const relatedLinks = newsLinks
      .filter((item) => item.path !== (route.path ?? '/'))
      .sort((left, right) => {
        const categoryRank = Number(right.category === route.category) - Number(left.category === route.category)
        const leftPublishedAt = left.publishedAtTimestamp ?? 0
        const rightPublishedAt = right.publishedAtTimestamp ?? 0

        return categoryRank || rightPublishedAt - leftPublishedAt
      })
      .slice(0, 3)

    if (relatedLinks.length > 0) {
      const related = doc.createElement('aside')
      const relatedHeading = doc.createElement('h2')
      relatedHeading.textContent = '相关阅读'
      related.append(relatedHeading)

      const list = doc.createElement('ul')

      for (const item of relatedLinks) {
        const listItem = doc.createElement('li')
        const link = doc.createElement('a')
        link.setAttribute('href', item.path)
        link.textContent = buildArticleHeadline(item.title)
        listItem.append(link)

        if (item.summary) {
          const desc = doc.createElement('p')
          desc.textContent = item.summary
          listItem.append(desc)
        }

        list.append(listItem)
      }

      related.append(list)
      main.append(related)
    }
  } else if (!notFound && newsLinks.length > 0 && (route.path === '/' || route.path === '/news')) {
    const list = doc.createElement('ul')

    for (const item of newsLinks) {
      const li = doc.createElement('li')
      const link = doc.createElement('a')
      link.setAttribute('href', item.path)
      link.textContent = buildArticleHeadline(item.title)
      li.append(link)

      if (item.summary) {
        const desc = doc.createElement('p')
        desc.textContent = item.summary
        li.append(desc)
      }

      list.append(li)
    }

    main.append(list)
  } else if (notFound) {
    const homeLink = doc.createElement('a')
    homeLink.setAttribute('href', '/')
    homeLink.textContent = '回到首页'
    main.append(homeLink)
  }

  noscript.append(nav, main)
  doc.body.append(noscript)
}
