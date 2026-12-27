import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'

import type { StatusResourceKey } from '../content/status-resources'
import { fetchStatus, mapStatusResources, type StatusData, type StatusResourceView } from './status'

export type ClientStatusState = 'loading' | 'ready' | 'failed'

export interface ClientStatus {
  state: Ref<ClientStatusState>
  resources: Ref<Record<StatusResourceKey, StatusResourceView> | null>
  load: (force?: boolean) => Promise<void>
  stop: () => void
}

export interface ClientStatusOptions {
  fetchImplementation?: typeof fetch
  immediate?: boolean
}

// 下载页只在用户真正打开确认框时读取状态;短时间内从状态页切到下载页时
// 复用同一份成功结果,避免同一浏览会话重复消耗 API 流量。
export const statusCacheTtlMs = 60_000
let cachedStatus: { data: StatusData; expiresAt: number } | null = null
let sharedStatusRequest: Promise<StatusData> | null = null

export interface ClientStatusNotice {
  color: 'info' | 'warning'
  icon: '$infoOutline' | '$alertCircleOutline'
  message: string
  role: 'status' | 'alert'
}

/** 下载对话框中的客户端状态提示：请求进度与同步状态到文案、图标与无障碍角色的映射。 */
export function clientStatusNotice(
  loadState: ClientStatusState,
  resource?: StatusResourceView
): ClientStatusNotice | null {
  if (loadState === 'loading') {
    return {
      color: 'info',
      icon: '$infoOutline',
      message: '正在检查客户端状态……',
      role: 'status'
    }
  }

  if (loadState === 'failed') {
    return {
      color: 'warning',
      icon: '$alertCircleOutline',
      message: '暂时无法确认该客户端状态。仍可继续下载，安装前请留意版本兼容性。',
      role: 'alert'
    }
  }

  if (!resource || resource.status.state === 'loading') {
    return {
      color: 'warning',
      icon: '$alertCircleOutline',
      message: '暂时未取得该客户端状态。仍可继续下载，安装前请留意版本兼容性。',
      role: 'alert'
    }
  }

  if (resource.status.state === 'error') {
    return {
      color: 'warning',
      icon: '$alertCircleOutline',
      message: '本地化客户端可能尚未同步至最新官方版本，仍可继续下载。',
      role: 'alert'
    }
  }

  return null
}

/**
 * 客户端状态请求生命周期:loading / ready / failed 状态、请求中止、
 * 过期请求防护与卸载清理。下载页与状态页共用,abort 语义只在这里定义一次。
 * fetchStatus 保持依赖注入 seam,测试直接注入 fetch 实现。
 */
export function useClientStatus({ fetchImplementation, immediate = true }: ClientStatusOptions = {}): ClientStatus {
  const state = ref<ClientStatusState>('loading')
  const resources = ref<Record<StatusResourceKey, StatusResourceView> | null>(null)
  let activeController: AbortController | null = null

  async function load(force = false) {
    activeController?.abort()
    const requestController = new AbortController()
    activeController = requestController
    state.value = 'loading'

    try {
      const statusData = fetchImplementation
        ? await fetchStatus(requestController.signal, fetchImplementation)
        : force
          ? await fetchStatus(requestController.signal)
          : await getCachedStatus()

      if (!fetchImplementation && force) {
        cachedStatus = {
          data: statusData,
          expiresAt: Date.now() + statusCacheTtlMs
        }
      }

      if (activeController === requestController) {
        resources.value = mapStatusResources(statusData)
        state.value = 'ready'
      }
    } catch (error) {
      if (activeController === requestController && !isAbortError(error)) {
        state.value = 'failed'
      }
    } finally {
      if (activeController === requestController) {
        activeController = null
      }
    }
  }

  function stop() {
    activeController?.abort()
    activeController = null
  }

  onMounted(() => {
    if (immediate) {
      void load()
    }
  })

  onBeforeUnmount(() => {
    stop()
  })

  return { state, resources, load, stop }
}

function getCachedStatus() {
  const now = Date.now()

  if (cachedStatus && cachedStatus.expiresAt > now) {
    return Promise.resolve(cachedStatus.data)
  }

  if (sharedStatusRequest) {
    return sharedStatusRequest
  }

  const request = fetchStatus()
    .then((data) => {
      cachedStatus = {
        data,
        expiresAt: Date.now() + statusCacheTtlMs
      }

      return data
    })
    .finally(() => {
      if (sharedStatusRequest === request) {
        sharedStatusRequest = null
      }
    })

  sharedStatusRequest = request
  return request
}

function isAbortError(error: unknown) {
  return error instanceof Error && error.name === 'AbortError'
}
