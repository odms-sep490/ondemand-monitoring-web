import { useEffect, useState } from 'react'
import { Button, Input, Modal, Select, Space, Spin, Tag } from 'antd'
import { SaveOutlined, ThunderboltOutlined } from '@ant-design/icons'
import { promptApi, type PromptSummaryView, type PromptVersionView } from '../../api/promptApi'

const VERSION_LABEL: Record<string, string> = {
  DRAFT: 'Bản nháp',
  TESTED: 'Đã kiểm thử',
  APPROVED: 'Đã phê duyệt',
  ACTIVE: 'Đang dùng',
  ARCHIVED: 'Đã lưu trữ',
  REJECTED: 'Bị từ chối',
}

type Props = {
  prompt: PromptSummaryView
  onChanged: () => Promise<void>
  onNotice: (message: string) => void
  onError: (message: string) => void
}

/** Xem và sửa nội dung một prompt. Component cha đặt `key={promptKey}` để state không lẫn giữa các prompt. */
export function PromptContentEditor({ prompt, onChanged, onNotice, onError }: Props) {
  const [versions, setVersions] = useState<PromptVersionView[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [content, setContent] = useState('')
  const [changeSummary, setChangeSummary] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<'' | 'draft' | 'apply'>('')

  const selected = versions.find((v) => v.id === selectedId) ?? null
  const dirty = selected !== null && content !== selected.templateContent

  const showVersion = (version: PromptVersionView) => {
    setSelectedId(version.id)
    setContent(version.templateContent)
  }

  const loadVersions = async (preferId?: string) => {
    try {
      const list = await promptApi.listVersions(prompt.promptKey)
      setVersions(list)
      const next =
        list.find((v) => v.id === preferId) ?? list.find((v) => v.status === 'ACTIVE') ?? list[0]
      if (next) showVersion(next)
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Không thể tải phiên bản prompt.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadVersions()
  }, [])

  const createDraft = () =>
    promptApi.createDraft(prompt.promptKey, {
      templateContent: content,
      changeSummary: changeSummary.trim() || undefined,
      parentVersionId: selectedId || undefined,
    })

  const handleSaveDraft = async () => {
    setBusy('draft')
    onError('')
    onNotice('')
    try {
      const created = await createDraft()
      setChangeSummary('')
      onNotice(`Đã lưu bản nháp v${created.versionNumber} (chưa áp dụng vận hành).`)
      await onChanged()
      await loadVersions(created.id)
    } catch (e) {
      onError(e instanceof Error ? e.message : 'Không thể lưu bản nháp.')
    } finally {
      setBusy('')
    }
  }

  const apply = async () => {
    if (!selected) return
    setBusy('apply')
    onError('')
    onNotice('')
    let target = selected
    let failure = ''
    try {
      if (dirty) {
        target = await createDraft()
        setChangeSummary('')
      }
      // Bản nháp phải được phê duyệt trước khi kích hoạt.
      if (target.status === 'DRAFT') await promptApi.approveVersion(prompt.promptKey, target.id)
      await promptApi.activateVersion(
        prompt.promptKey,
        target.id,
        `Quản trị viên kích hoạt v${target.versionNumber}`,
      )
      onNotice(`Đã áp dụng v${target.versionNumber} cho ${prompt.promptKey}.`)
    } catch (e) {
      failure = e instanceof Error ? e.message : 'Không thể áp dụng phiên bản.'
    }
    // Tải lại cả khi lỗi: bản nháp có thể đã được tạo trước bước bị lỗi.
    await onChanged()
    await loadVersions(target.id)
    // Báo lỗi sau cùng vì tải lại danh sách sẽ xóa thông báo lỗi cũ.
    if (failure) onError(failure)
    setBusy('')
  }

  const handleApply = () => {
    Modal.confirm({
      title: `Áp dụng nội dung này cho ${prompt.promptKey}?`,
      content: 'Thay đổi có hiệu lực ngay với dịch vụ AI, không cần khởi động lại.',
      okText: 'Áp dụng ngay',
      cancelText: 'Hủy',
      onOk: apply,
    })
  }

  if (loading) return <div className="aiops-loading"><Spin /></div>
  if (!selected) return null

  return (
    <div className="aiops-stack">
      <Space wrap size={8}>
        <Select
          aria-label="Phiên bản"
          value={selectedId}
          disabled={busy !== ''}
          style={{ width: 260 }}
          onChange={(id) => {
            const version = versions.find((v) => v.id === id)
            if (version) showVersion(version)
          }}
          options={versions.map((v) => ({
            value: v.id,
            label: `v${v.versionNumber} · ${VERSION_LABEL[v.status] ?? v.status}`,
          }))}
        />
        {selected.changeSummary && <small>{selected.changeSummary}</small>}
      </Space>

      {prompt.variableSchema.length > 0 && (
        <div className="aiops-prompt-vars">
          <small>Biến hỗ trợ (bấm để chèn):</small>
          <Space wrap size={6}>
            {prompt.variableSchema.map((v) => (
              <Tag
                key={v.name}
                color={v.required ? 'red' : 'blue'}
                style={{ cursor: 'pointer' }}
                onClick={() => setContent((c) => `${c} {{${v.name}}}`)}
              >
                {`{{${v.name}}}`} {v.required ? '(bắt buộc)' : '(tùy chọn)'}
              </Tag>
            ))}
          </Space>
        </div>
      )}

      <Input.TextArea
        aria-label="Nội dung prompt"
        rows={12}
        value={content}
        onChange={(e) => setContent(e.target.value)}
        spellCheck={false}
        className="aiops-prompt-editor"
      />

      <div className="aiops-prompt-footer">
        <small className="aiops-prompt-counter">
          {content.length} ký tự · Ước tính ~{Math.ceil(content.length / 3.5)} token
        </small>
        <Space wrap size={8}>
          <Input
            placeholder="Mô tả thay đổi..."
            value={changeSummary}
            onChange={(e) => setChangeSummary(e.target.value)}
            style={{ width: 240 }}
          />
          <Button
            icon={<SaveOutlined />}
            disabled={!dirty || !content.trim() || busy === 'apply'}
            loading={busy === 'draft'}
            onClick={() => void handleSaveDraft()}
          >
            Lưu bản nháp
          </Button>
          <Button
            type="primary"
            icon={<ThunderboltOutlined />}
            disabled={(!dirty && selected.status === 'ACTIVE') || !content.trim() || busy === 'draft'}
            loading={busy === 'apply'}
            onClick={handleApply}
          >
            Áp dụng
          </Button>
        </Space>
      </div>
    </div>
  )
}
