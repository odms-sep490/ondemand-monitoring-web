import { useMemo, useState } from 'react'
import {
  CheckCircleOutlined,
  SearchOutlined,
  SettingOutlined,
  UserAddOutlined,
} from '@ant-design/icons'
import { Alert, Button, Empty, Input, Modal, Popconfirm, Tag, message } from 'antd'

import type { AvailableOperator } from '../../../../staff/api/operatorApi'
import { staffLicenseApi } from '../../../../staff/api/staffLicenseApi'
import type { QualifiedTechnicalOption } from '../../../../maintenance-workflow/types'

type Props = {
  open: boolean
  onClose: () => void
  staff: AvailableOperator[]
  qualifiedTechnicals: QualifiedTechnicalOption[]
  loading?: boolean
  lang: 'vi' | 'en'
  onChanged: () => Promise<void> | void
}

function todayIso(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function OfficeTechnicalRoleModal({
  open,
  onClose,
  staff,
  qualifiedTechnicals,
  loading = false,
  lang,
  onChanged,
}: Props) {
  const isEnglish = lang === 'en'
  const [query, setQuery] = useState('')
  const [busyUserId, setBusyUserId] = useState<string | null>(null)
  const [errorText, setErrorText] = useState<string | null>(null)

  const qualifiedById = useMemo(() => {
    const map = new Map<string, QualifiedTechnicalOption>()
    for (const item of qualifiedTechnicals) {
      map.set(item.id, item)
    }
    return map
  }, [qualifiedTechnicals])

  const filteredStaff = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = staff.filter((member) => {
      if (!q) return true
      return (
        member.fullName.toLowerCase().includes(q) ||
        (member.email ?? '').toLowerCase().includes(q)
      )
    })
    return [...list].sort((a, b) => {
      const aTech = qualifiedById.has(a.id) ? 0 : 1
      const bTech = qualifiedById.has(b.id) ? 0 : 1
      if (aTech !== bTech) return aTech - bTech
      return a.fullName.localeCompare(b.fullName, isEnglish ? 'en' : 'vi')
    })
  }, [staff, query, qualifiedById, isEnglish])

  const handleAssignTechnical = async (member: AvailableOperator) => {
    setBusyUserId(member.id)
    setErrorText(null)
    try {
      const shortCode = `${Date.now().toString(36).toUpperCase()}-${member.id.slice(0, 6).toUpperCase()}`
      const created = await staffLicenseApi.create({
        userId: member.id,
        licenseType: 'TECHNICAL',
        licenseNumber: `TECH-OFF-${shortCode}`,
        licenseName: isEnglish
          ? 'UAV Maintenance Technical Qualification (Office Assignment)'
          : 'Chứng nhận Kỹ thuật bảo trì UAV (Gán từ Văn phòng)',
        issuingAuthority: 'OnDemand Monitor Operations',
        issuedDate: todayIso(),
        expiryDate: null,
        licenseStatus: 'ACTIVE',
        notes: 'Quick-assigned TECHNICAL role from Manager 3D Office.',
      })
      await staffLicenseApi
        .verify(created.id, 'VERIFIED', 'Verified via Manager 3D Office quick TECHNICAL assignment')
        .catch(() => undefined)
      await onChanged()
      message.success(
        isEnglish
          ? `Assigned Maintenance Technical role to ${member.fullName}.`
          : `Đã gán vai trò Kỹ thuật bảo trì cho ${member.fullName}.`,
      )
    } catch (err) {
      setErrorText(
        err instanceof Error
          ? err.message
          : isEnglish
            ? 'Could not assign Technical role.'
            : 'Không thể gán vai trò Kỹ thuật bảo trì.',
      )
    } finally {
      setBusyUserId(null)
    }
  }

  const handleRevokeTechnical = async (member: AvailableOperator) => {
    setBusyUserId(member.id)
    setErrorText(null)
    try {
      const licenses = await staffLicenseApi.list(member.id)
      const activeTech = licenses.filter(
        (lic) => lic.licenseType === 'TECHNICAL' && lic.licenseStatus === 'ACTIVE',
      )
      if (activeTech.length === 0) {
        setErrorText(
          isEnglish
            ? `${member.fullName} currently holds Technical qualification via an active Mission MAINTAINER assignment rather than a standalone Technical license.`
            : `${member.fullName} đang có quyền Kỹ thuật từ phân công Bảo trì trong mission đang chạy, không có chứng chỉ Kỹ thuật riêng để thu hồi.`,
        )
        return
      }
      for (const lic of activeTech) {
        await staffLicenseApi.revoke(lic.id, 'Revoked from Manager 3D Office')
      }
      await onChanged()
      message.success(
        isEnglish
          ? `Removed Technical role from ${member.fullName}.`
          : `Đã gỡ vai trò Kỹ thuật bảo trì của ${member.fullName}.`,
      )
    } catch (err) {
      setErrorText(
        err instanceof Error
          ? err.message
          : isEnglish
            ? 'Could not remove Technical role.'
            : 'Không thể gỡ vai trò Kỹ thuật bảo trì.',
      )
    } finally {
      setBusyUserId(null)
    }
  }

  return (
    <Modal
      open={open}
      onCancel={onClose}
      footer={null}
      width={620}
      destroyOnClose
      title={
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <SettingOutlined />
          {isEnglish
            ? 'Assign Technical Role (Always Available)'
            : 'Gán vai trò Kỹ thuật bảo trì (Không cần mission)'}
        </span>
      }
    >
      <div className="mgr-office-tech-modal-summary">
        <span>
          {isEnglish
            ? 'Assign or remove standalone TECHNICAL role directly without waiting for a mission.'
            : 'Gán hoặc gỡ vai trò Kỹ thuật bảo trì trực tiếp tại văn phòng, không cần đợi có mission.'}
        </span>
        <Tag color="blue" style={{ margin: 0, flexShrink: 0 }}>
          {qualifiedTechnicals.length}/{staff.length} {isEnglish ? 'Technical' : 'Kỹ thuật'}
        </Tag>
      </div>

      {errorText && (
        <Alert
          type="error"
          showIcon
          closable
          onClose={() => setErrorText(null)}
          message={errorText}
          style={{ marginBottom: 12 }}
        />
      )}

      <Input
        allowClear
        size="large"
        prefix={<SearchOutlined />}
        placeholder={isEnglish ? 'Search staff by name or email…' : 'Tìm nhân sự theo tên hoặc email…'}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        style={{ marginBottom: 12, borderRadius: 10 }}
      />

      <div className="mgr-office-tech-modal-list">
        {filteredStaff.length === 0 ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={
              loading
                ? isEnglish
                  ? 'Loading staff…'
                  : 'Đang tải danh sách nhân sự…'
                : isEnglish
                  ? 'No matching staff found.'
                  : 'Không tìm thấy nhân sự phù hợp.'
            }
          />
        ) : (
          filteredStaff.map((member) => {
            const qualified = qualifiedById.get(member.id)
            const isBusy = busyUserId === member.id
            const initials = member.fullName
              .trim()
              .split(/\s+/)
              .slice(-2)
              .map((part) => part[0])
              .join('')
              .toUpperCase()
            return (
              <div
                key={member.id}
                className={`mgr-office-tech-row${qualified ? ' is-qualified' : ''}`}
              >
                <div className="mgr-office-tech-row-info">
                  <span className="mgr-office-tech-avatar">{initials}</span>
                  <div style={{ minWidth: 0 }}>
                    <div className="mgr-office-tech-name">
                      <strong>{member.fullName}</strong>
                      {qualified && (
                        <Tag color="success" icon={<CheckCircleOutlined />} style={{ margin: 0 }}>
                          {isEnglish ? 'Technical' : 'Kỹ thuật bảo trì'}
                        </Tag>
                      )}
                    </div>
                    <div className="mgr-office-tech-email">{member.email || '—'}</div>
                  </div>
                </div>

                {qualified ? (
                  <Popconfirm
                    title={
                      isEnglish
                        ? `Remove Technical role from ${member.fullName}?`
                        : `Gỡ vai trò Kỹ thuật của ${member.fullName}?`
                    }
                    okText={isEnglish ? 'Remove' : 'Gỡ'}
                    cancelText={isEnglish ? 'Cancel' : 'Hủy'}
                    onConfirm={() => void handleRevokeTechnical(member)}
                  >
                    <Button size="middle" danger loading={isBusy} disabled={Boolean(busyUserId) && !isBusy}>
                      {isEnglish ? 'Remove' : 'Gỡ vai trò'}
                    </Button>
                  </Popconfirm>
                ) : (
                  <Button
                    type="primary"
                    size="middle"
                    icon={<UserAddOutlined />}
                    loading={isBusy}
                    disabled={Boolean(busyUserId) && !isBusy}
                    onClick={() => void handleAssignTechnical(member)}
                  >
                    {isEnglish ? 'Assign Technical' : 'Gán Kỹ thuật'}
                  </Button>
                )}
              </div>
            )
          })
        )}
      </div>
    </Modal>
  )
}
