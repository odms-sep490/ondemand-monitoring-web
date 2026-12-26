import {
  lazy,
  Suspense,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import {
  AppstoreOutlined,
  CalendarOutlined,
  FileTextOutlined,
  SearchOutlined,
  UserOutlined,
} from '@ant-design/icons'
import { Button, Drawer, Skeleton, Input, Modal, type InputRef } from 'antd'
import { parseCustomerRoute } from '../../../features/customer/routes'
import { useAuthSession } from '../../../features/auth/hooks/useAuthSession'
import type { UserRole } from '../../../features/auth/types'
import { useLanguage } from '../../i18n'
import {
  destination,
  useSearchEnabled,
  useSearchResults,
  type Kind,
  type Hit,
} from './searchApi'
import './globalSearch.css'

const ServicePreview = lazy(() => import('./ServicePreview'))

const icons = {
  ORDER: FileTextOutlined,
  MISSION: CalendarOutlined,
  SERVICE: AppstoreOutlined,
  ACCOUNT: UserOutlined,
}
const labels = {
  vi: {
    ORDER: 'Đơn hàng',
    MISSION: 'Nhiệm vụ',
    SERVICE: 'Dịch vụ',
    ACCOUNT: 'Tài khoản',
  },
  en: {
    ORDER: 'Orders',
    MISSION: 'Missions',
    SERVICE: 'Services',
    ACCOUNT: 'Accounts',
  },
}
function highlight(text: string, term: string) {
  const fold = (value: string) =>
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replaceAll('đ', 'd')
  const value = text.normalize()
  const start = fold(value).indexOf(fold(term))
  if (start < 0 || !term) return value
  const end = start + term.length
  return (
    <>
      {value.slice(0, start)}
      <mark>{value.slice(start, end)}</mark>
      {value.slice(end)}
    </>
  )
}

export function usePortalSearch() {
  const { user, sessionKey } = useAuthSession()
  const key = user ? [sessionKey, user.id, user.role].join(':') : ''
  const enabled = useSearchEnabled(key)
  return enabled && user ? { key, role: user.role } : undefined
}

export function HeaderSearch({ children }: { children: ReactNode }) {
  const search = usePortalSearch()
  return search ? (
    <GlobalSearch key={search.key} role={search.role} />
  ) : (
    children
  )
}

export function GlobalSearch({ role }: { role: UserRole }) {
  const { lang } = useLanguage()
  const vi = lang === 'vi'
  const names = labels[lang]
  const placeholder =
    role === 'ADMIN'
      ? vi
        ? 'Tìm tài khoản, dịch vụ'
        : 'Find accounts, services'
      : role === 'STAFF'
        ? vi
          ? 'Tìm nhiệm vụ được giao'
          : 'Find assigned missions'
        : vi
          ? 'Tìm đơn, nhiệm vụ, dịch vụ'
          : 'Find orders, missions, services'
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState('')
  const [composing, setComposing] = useState(false)
  const [type, setType] = useState<Kind>()
  const [attempt, retry] = useState(0)
  const [selected, select] = useState(-1)
  const [pending, setPending] = useState<string>()
  const [service, showService] = useState<Hit>()
  const input = useRef<InputRef>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const list = useId()
  const query = value.trim().normalize().replace(/\s+/g, ' ')
  const term =
    open && !composing && query.length >= 2 && /[\p{L}\p{N}]/u.test(query)
      ? query
      : ''
  const result = useSearchResults(term, type, attempt)
  const groups = result?.groups ?? []
  const rows = groups.flatMap((g) =>
    g.items.map((item) => ({ item, kind: g.type })),
  )
  const active = selected >= 0 && selected < rows.length ? selected : 0
  function reset() {
    setValue('')
    setType(undefined)
    setOpen(false)
    setComposing(false)
    select(-1)
    retry((n) => n + 1)
    showService(undefined)
    setPending(undefined)
  }
  function close() {
    reset()
    input.current?.blur()
    if (trigger.current?.offsetWidth) trigger.current.focus()
  }
  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) reset()
    }
    if (open) document.addEventListener('pointerdown', outside)
    window.addEventListener('hashchange', reset)
    return () => {
      document.removeEventListener('pointerdown', outside)
      window.removeEventListener('hashchange', reset)
    }
  }, [open])
  useEffect(() => {
    if (open) input.current?.focus()
  }, [open])
  function choose(index: number) {
    const row = rows[index]
    if (!row) return
    const { kind, item } = row
    close()
    if (kind === 'SERVICE' && (role === 'CUSTOMER' || role === 'MANAGER'))
      return showService(item)
    const href = destination(role, kind, item)
    if (!href) return
    if (
      role === 'CUSTOMER' &&
      parseCustomerRoute(window.location.hash).screen === 'createOrder'
    ) {
      setPending(href)
      return
    }
    window.location.hash = href
  }
  const status = !term
    ? vi
      ? 'Nhập ít nhất 2 ký tự để tìm kiếm'
      : 'Type at least 2 characters'
    : !result
      ? vi
        ? 'Đang tìm…'
        : 'Searching…'
      : result.error === 429
        ? vi
          ? 'Bạn tìm quá nhanh. Vui lòng đợi một chút.'
          : 'Please wait before searching again.'
        : result.error
          ? vi
            ? 'Chưa thể tìm kiếm.'
            : 'Search is unavailable.'
          : !rows.length
            ? vi
              ? 'Không tìm thấy kết quả phù hợp'
              : 'No matching results'
            : ''
  let index = 0
  return (
    <>
      <div
        className={'gs-root' + (open ? ' gs-open' : '')}
        ref={root}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) reset()
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && !e.nativeEvent.isComposing) {
            e.stopPropagation()
            close()
          }
        }}
      >
        <Button
          className="gs-trigger"
          aria-label={placeholder}
          icon={<SearchOutlined />}
          onClick={() => setOpen(true)}
        />
        <div className="gs-box">
          <Input
            ref={input}
            allowClear
            prefix={<SearchOutlined aria-hidden />}
            maxLength={80}
            role="combobox"
            aria-label={placeholder}
            aria-autocomplete="list"
            aria-expanded={open}
            aria-controls={open ? list : undefined}
            aria-activedescendant={rows.length ? list + active : undefined}
            placeholder={placeholder}
            value={value}
            autoComplete="off"
            onFocus={() => setOpen(true)}
            onCompositionStart={() => setComposing(true)}
            onCompositionEnd={() => setComposing(false)}
            onChange={(e) => {
              setValue(e.target.value)
              setOpen(true)
              setType(undefined)
              select(-1)
              retry((n) => n + 1)
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || !rows.length) return
              if (e.key === 'Enter') {
                e.preventDefault()
                choose(active)
              }
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault()
                const next =
                  (active + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) %
                  rows.length
                select(next)
                document
                  .getElementById(list + next)
                  ?.scrollIntoView?.({ block: 'nearest' })
              }
            }}
          />
          {open && (
            <Button type="text" className="gs-close" onClick={close}>
              {vi ? 'Đóng' : 'Close'}
            </Button>
          )}
        </div>
        {open && (
          <div className="gs-panel" onMouseDown={(e) => e.preventDefault()}>
            <div role="status" className="gs-status">
              {status ||
                (vi ? rows.length + ' kết quả' : rows.length + ' results')}
              {result?.error && (
                <Button type="link" onClick={() => retry((n) => n + 1)}>
                  {vi ? 'Thử lại' : 'Retry'}
                </Button>
              )}
              {type && (
                <Button
                  type="link"
                  onClick={() => {
                    setType(undefined)
                    select(-1)
                    input.current?.focus()
                  }}
                >
                  {vi ? 'Tất cả' : 'All'}
                </Button>
              )}
            </div>
            <div id={list} role="listbox" aria-label={placeholder}>
              {groups.map((group) => {
                const Icon = icons[group.type]
                return (
                  <div
                    role="group"
                    key={group.type}
                    aria-label={names[group.type]}
                  >
                    <div className="gs-label">{names[group.type]}</div>
                    {group.items.map((item) => {
                      const i = index++
                      return (
                        <div
                          key={item.id}
                          role="option"
                          id={list + i}
                          aria-selected={i === active}
                          onMouseMove={() => select(i)}
                          onClick={() => choose(i)}
                        >
                          <Icon aria-hidden />
                          <span>
                            <strong>{highlight(item.title, term)}</strong>
                            {item.subtitle && (
                              <small>{highlight(item.subtitle, term)}</small>
                            )}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                )
              })}
            </div>
            {groups
              .filter((g) => g.hasMore)
              .map((g) =>
                type ? (
                  <div className="gs-status" key={g.type}>
                    {vi
                      ? 'Nhập thêm ký tự để thu hẹp kết quả.'
                      : 'Type more to narrow the results.'}
                  </div>
                ) : (
                  <Button
                    type="link"
                    key={g.type}
                    onClick={() => {
                      setType(g.type)
                      select(-1)
                      input.current?.focus()
                    }}
                  >
                    {vi ? 'Xem thêm' : 'More'} · {names[g.type]}
                  </Button>
                ),
              )}
          </div>
        )}
      </div>
      <Modal
        open={!!pending}
        title={vi ? 'Rời trang tạo đơn?' : 'Leave this order?'}
        okText={vi ? 'Mở kết quả' : 'Open result'}
        cancelText={vi ? 'Ở lại' : 'Stay'}
        onCancel={() => setPending(undefined)}
        onOk={() => {
          if (pending) window.location.hash = pending
          setPending(undefined)
        }}
      >
        {vi
          ? 'Những thay đổi chưa lưu có thể bị mất.'
          : 'Unsaved changes may be lost.'}
      </Modal>
      <Drawer
        title={vi ? 'Chi tiết dịch vụ' : 'Service details'}
        open={!!service}
        onClose={() => showService(undefined)}
        width="100%"
        styles={{ wrapper: { maxWidth: 490 } }}
      >
        {service && (
          <Suspense fallback={<Skeleton active />}>
            <ServicePreview
              key={service.id}
              id={service.id}
              customer={role === 'CUSTOMER'}
            />
          </Suspense>
        )}
      </Drawer>
    </>
  )
}
