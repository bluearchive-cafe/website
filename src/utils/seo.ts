import type { RouteLocationNormalizedLoaded } from 'vue-router'

import { findNewsMetaArticle } from '../content/news-meta'
import {
  applySeoToDocument,
  buildArticleSeo,
  buildRouteBreadcrumbs,
  buildRouteUrl,
  resolveRouteSeo
} from '../shared/seo.mjs'
import {
  defaultDescription,
  notFoundSeo,
  routeNames,
  siteTitle,
  staticRoutes
} from '../shared/site-routes.mjs'

// head 写入序列在 shared/seo.mjs 的 applySeoToDocument 中唯一实现;
// 浏览器端适配器只负责把当前路由解析成 SeoInfo 与文章数据。
export function applyRouteSeo(route: RouteLocationNormalizedLoaded) {
  const article = route.name === routeNames.newsArticle ? findNewsMetaArticle(route.params.slug) : undefined
  const isNotFound = route.name === routeNames.notFound || (route.name === routeNames.newsArticle && !article)
  const seo = getRouteSeo(route, article)
  const url = isNotFound ? '' : buildRouteUrl(route.path)
  const breadcrumbs = isNotFound
    ? []
    : buildRouteBreadcrumbs(route.path, seo.title, { isArticle: Boolean(article) })

  applySeoToDocument(document, seo, { url, article, breadcrumbs })
}

function getRouteSeo(
  route: RouteLocationNormalizedLoaded,
  article: ReturnType<typeof findNewsMetaArticle>
) {
  if (route.name === routeNames.newsArticle) {
    if (!article) {
      return resolveRouteSeo(notFoundSeo)
    }

    return buildArticleSeo(article)
  }

  if (typeof route.name === 'string') {
    const staticRoute = staticRoutes.find((item) => item.name === route.name)

    if (staticRoute) {
      return resolveRouteSeo(staticRoute)
    }
  }

  return route.name === routeNames.notFound
    ? resolveRouteSeo(notFoundSeo)
    : resolveRouteSeo({ title: siteTitle, description: defaultDescription })
}
