import { describe, expect, it } from 'vitest'

import { notFoundSeo, staticRoutes } from '../src/shared/site-routes.mjs'
import { renderRouteHtml } from './static-html.mjs'

const source = '<!doctype html><html><head><title>Base</title><meta name="robots" content="index, follow"><link rel="canonical" href="https://bluearchive.cafe/"></head><body><div id="app"></div></body></html>'

describe('renderRouteHtml', () => {
  it('renders route-specific metadata, breadcrumbs, and noscript fallback before client execution', () => {
    const newsRoute = staticRoutes.find((route) => route.name === 'news')
    const output = renderRouteHtml(source, newsRoute, {
      newsLinks: [{ path: '/news/test', title: '测试文章 - 蔚蓝咖啡厅', summary: '测试摘要' }]
    })

    expect(output).toContain('<title>新闻 - 蔚蓝咖啡厅</title>')
    expect(output).toContain('content="查看蔚蓝咖啡厅的汉化更新、使用教程与站点公告。"')
    expect(output).toContain('href="https://bluearchive.cafe/news"')
    expect(output).toContain('id="jsonld-breadcrumb"')
    expect(output).toContain('<noscript data-seo-fallback="">')
    expect(output).toContain('<h1>新闻</h1>')
    expect(output).toContain('href="/news/test"')
  })

  it('renders article metadata, json-ld, and noscript article fallback', () => {
    const output = renderRouteHtml(source, {
      path: '/news/test',
      title: '测试文章 - 蔚蓝咖啡厅',
      description: '测试摘要',
      type: 'article',
      author: '测试作者',
      category: '公告',
      wordCount: 320,
      publishedAt: '2026-01-02T03:04+08:00',
      publishedAtDateTime: '2026-01-02T03:04',
      slug: 'test'
    }, {
      newsLinks: [
        { path: '/news/other', title: '其他文章', summary: '其他摘要', category: '其他', publishedAtTimestamp: 2 },
        { path: '/news/same-category', title: '同分类文章', summary: '同分类摘要', category: '公告', publishedAtTimestamp: 1 }
      ]
    })

    expect(output).toContain('property="article:published_time" content="2026-01-02T03:04+08:00"')
    expect(output).toContain('id="jsonld-article"')
    expect(output).toContain('id="jsonld-breadcrumb"')
    expect(output).toContain('"headline":"测试文章"')
    expect(output).toContain('"articleSection":"公告"')
    expect(output).toContain('"wordCount":320')
    expect(output).toContain('<h1>测试文章</h1>')
    expect(output).toContain('href="/news"')
    expect(output.indexOf('href="/news/same-category"')).toBeLessThan(output.indexOf('href="/news/other"'))
  })

  it('escapes html-sensitive characters in serialized article json-ld', () => {
    const output = renderRouteHtml(source, {
      path: '/news/unsafe',
      title: '</script><script>alert(1)</script> - 蔚蓝咖啡厅',
      description: 'A & B',
      type: 'article',
      author: '<img src=x onerror=alert(1)>',
      publishedAt: '2026-01-02',
      slug: 'unsafe'
    })
    const jsonLd = output.match(/<script id="jsonld-article"[^>]*>(.*?)<\/script>/s)?.[1] ?? ''

    expect(jsonLd).not.toContain('</script><script>alert(1)</script>')
    expect(jsonLd).toContain('\\u003c/script\\u003e\\u003cscript\\u003ealert(1)')
    expect(jsonLd).toContain('A \\u0026 B')
  })

  it('marks 404 html as noindex and removes canonical metadata and breadcrumbs', () => {
    const output = renderRouteHtml(source, notFoundSeo, { notFound: true })

    expect(output).toContain('content="noindex, follow"')
    expect(output).not.toContain('rel="canonical"')
    expect(output).not.toContain('property="og:url"')
    expect(output).not.toContain('id="jsonld-breadcrumb"')
    expect(output).toContain('href="/"')
  })
})
