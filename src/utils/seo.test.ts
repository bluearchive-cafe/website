// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RouteLocationNormalizedLoaded } from 'vue-router'

const article = {
  title: '测试新闻',
  summary: '测试摘要',
  category: '公告',
  publishedAt: '2026-01-02 03:04',
  publishedAtDateTime: '2026-01-02T03:04',
  author: '测试作者',
  slug: 'known-article'
}

vi.mock('../content/news-meta', () => ({
  findNewsMetaArticle: vi.fn((slug: string) => (slug === 'known-article' ? article : undefined))
}))

const { applyRouteSeo } = await import('./seo')

function createRoute(
  name: string,
  path: string,
  params: RouteLocationNormalizedLoaded['params'] = {},
  fullPath = path
) {
  return {
    name,
    path,
    fullPath,
    params
  } as RouteLocationNormalizedLoaded
}

function getMeta(attribute: 'name' | 'property', key: string) {
  return document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`)
}

describe('applyRouteSeo', () => {
  beforeEach(() => {
    document.head.innerHTML = ''
    document.title = ''
  })

  it('sets seo tags for a regular route', () => {
    applyRouteSeo(createRoute('download', '/download'))

    expect(document.title).toBe('下载 - 蔚蓝咖啡厅')
    expect(getMeta('name', 'description')?.content).toBe(
      '下载 BlueArchive.Cafe Android、iOS、Windows、macOS 与 Linux 客户端和启动器，附安装说明。'
    )
    expect(getMeta('property', 'og:title')?.content).toBe('下载 - 蔚蓝咖啡厅')
    expect(getMeta('name', 'twitter:card')?.content).toBe('summary_large_image')
    expect(document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href).toBe(
      'https://bluearchive.cafe/download'
    )
    expect(document.head.querySelector('script[id="jsonld-breadcrumb"]')).not.toBeNull()
  })

  it('removes article metadata when the next route is not an article', () => {
    applyRouteSeo(createRoute('news-article', '/news/known-article', { slug: 'known-article' }))
    expect(getMeta('property', 'article:published_time')?.content).toBe('2026-01-02T03:04+08:00')
    expect(getMeta('property', 'article:section')?.content).toBe('公告')
    expect(getMeta('property', 'article:author')?.content).toBe('测试作者')
    expect(getMeta('name', 'robots')?.content).toBe('index, follow')

    applyRouteSeo(createRoute('download', '/download'))
    expect(getMeta('property', 'article:published_time')).toBeNull()
    expect(getMeta('property', 'article:section')).toBeNull()
    expect(getMeta('property', 'article:author')).toBeNull()
  })

  it('excludes query and hash values from the canonical url', () => {
    applyRouteSeo(createRoute('download', '/download', {}, '/download?show_hidden=1#options'))

    expect(document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.href).toBe(
      'https://bluearchive.cafe/download'
    )
  })

  it('marks missing routes and missing articles as noindex and removes canonical and og:url', () => {
    applyRouteSeo(createRoute('download', '/download'))
    expect(document.head.querySelector('link[rel="canonical"]')).not.toBeNull()

    applyRouteSeo(createRoute('not-found', '/missing'))
    expect(getMeta('name', 'robots')?.content).toBe('noindex, follow')
    expect(document.head.querySelector('link[rel="canonical"]')).toBeNull()
    expect(getMeta('property', 'og:url')).toBeNull()
    expect(document.head.querySelector('script[id="jsonld-breadcrumb"]')).toBeNull()

    applyRouteSeo(createRoute('news-article', '/news/missing', { slug: 'missing' }))
    expect(getMeta('name', 'robots')?.content).toBe('noindex, follow')
    expect(document.head.querySelector('link[rel="canonical"]')).toBeNull()
    expect(getMeta('property', 'og:url')).toBeNull()
    expect(document.head.querySelector('script[id="jsonld-article"]')).toBeNull()
    expect(document.head.querySelector('script[id="jsonld-breadcrumb"]')).toBeNull()
  })

  it('adds and removes article json-ld across navigation', () => {
    applyRouteSeo(createRoute('news-article', '/news/known-article', { slug: 'known-article' }))
    const schema = JSON.parse(document.head.querySelector('script[id="jsonld-article"]')?.textContent ?? '{}') as {
      headline: string
      datePublished: string
      author: { name: string }
    }

    expect(schema.headline).toBe('测试新闻')
    expect(schema.author.name).toBe('测试作者')
    expect(schema.datePublished).toBe('2026-01-02T03:04+08:00')

    applyRouteSeo(createRoute('news', '/news'))
    expect(document.head.querySelector('script[id="jsonld-article"]')).toBeNull()
  })
})
