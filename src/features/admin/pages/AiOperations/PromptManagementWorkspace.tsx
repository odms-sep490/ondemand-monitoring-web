import { isChecklistVisionPrompt, PromptRuntimeModelDisplay } from './PromptRuntimeModelDisplay'
import { useEffect, useMemo, useState } from 'react'
import { Alert, Button, Empty, Input, Modal, Select, Space, Spin, Tag } from 'antd'
import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons'
import { promptApi, type PromptSummaryView } from '../../api/promptApi'
import { PromptContentEditor } from './PromptContentEditor'

const PROMPT_TYPE_LABEL: Record<string, string> = {
  SYSTEM: 'Hệ thống',
  USER_TEMPLATE: 'Mẫu người dùng',
  JUDGE: 'Đánh giá',
  EXPLANATION: 'Giải thích',
  SUMMARIZATION: 'Tóm tắt',
}

const FEATURE_OPTIONS = [
  { value: 'REPORT_STUDIO', label: 'Báo cáo kiểm tra AI' },
  { value: 'ORDER_CONSULTANT', label: 'Tư vấn đặt đơn' },
  { value: 'MISSION_PLANNING', label: 'Lập kế hoạch bay' },
  { value: 'CHECKLIST_VISION', label: 'Kiểm ảnh Checklist' },
]

const PROMPT_TYPE_OPTIONS = [
  { value: 'SYSTEM', label: 'Hệ thống (SYSTEM)' },
  { value: 'USER_TEMPLATE', label: 'Mẫu người dùng (USER_TEMPLATE)' },
  { value: 'JUDGE', label: 'Đánh giá (JUDGE)' },
  { value: 'EXPLANATION', label: 'Giải thích (EXPLANATION)' },
  { value: 'SUMMARIZATION', label: 'Tóm tắt (SUMMARIZATION)' },
]

export function PromptManagementWorkspace() {
  const [prompts, setPrompts] = useState<PromptSummaryView[]>([])
  const [selectedKey, setSelectedKey] = useState('')
  const [search, setSearch] = useState('')
  const [featureFilter, setFeatureFilter] = useState('ALL')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  // CRUD modals state
  const [createOpen, setCreateOpen] = useState(false)
  const [createForm, setCreateForm] = useState({
    promptKey: '',
    displayName: '',
    description: '',
    feature: 'REPORT_STUDIO',
    promptType: 'SYSTEM',
    modelBinding: 'odm-order-qwen:3b',
    languages: 'vi',
    templateContent: '',
  })
  const [editMetaOpen, setEditMetaOpen] = useState(false)
  const [editMetaForm, setEditMetaForm] = useState({
    displayName: '',
    description: '',
    feature: 'REPORT_STUDIO',
    promptType: 'SYSTEM',
    modelBinding: 'odm-order-qwen:3b',
    languages: 'vi',
    enabled: true,
  })

  const loadPrompts = async () => {
    setLoading(true)
    setError('')
    try {
      const list = await promptApi.listPrompts(featureFilter, search)
      setPrompts(list)
      if (list.length > 0 && !list.some((p) => p.promptKey === selectedKey)) {
        setSelectedKey(list[0].promptKey)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể tải danh sách Prompt.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadPrompts()
  }, [featureFilter])

  const selectedPrompt = useMemo(
    () => prompts.find((p) => p.promptKey === selectedKey) ?? null,
    [prompts, selectedKey],
  )
  const handleCreatePrompt = async () => {
    if (!createForm.promptKey.trim() || !createForm.displayName.trim() || !createForm.templateContent.trim()) {
      setError('Vui lòng nhập đầy đủ Mã Prompt, Tên hiển thị và Nội dung prompt.')
      return
    }
    setBusy('create-prompt')
    setError('')
    setNotice('')
    try {
      const created = await promptApi.createPrompt({
        promptKey: createForm.promptKey.trim(),
        displayName: createForm.displayName.trim(),
        description: createForm.description.trim(),
        feature: createForm.feature,
        promptType: createForm.promptType,
        modelBinding: createForm.modelBinding.trim(),
        languages: createForm.languages.trim() || 'vi',
        templateContent: createForm.templateContent,
      })
      setCreateOpen(false)
      setCreateForm({
        promptKey: '',
        displayName: '',
        description: '',
        feature: 'REPORT_STUDIO',
        promptType: 'SYSTEM',
        modelBinding: 'odm-order-qwen:3b',
        languages: 'vi',
        templateContent: '',
      })
      setSelectedKey(created.promptKey)
      setNotice(`Đã tạo prompt mới "${created.promptKey}" (v1 · Đang dùng).`)
      await loadPrompts()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể tạo prompt mới.')
    } finally {
      setBusy('')
    }
  }

  const handleOpenEditMeta = () => {
    if (!selectedPrompt) return
    setEditMetaForm({
      displayName: selectedPrompt.displayName,
      description: selectedPrompt.description,
      feature: selectedPrompt.feature,
      promptType: selectedPrompt.promptType,
      modelBinding: selectedPrompt.modelBinding,
      languages: selectedPrompt.languages,
      enabled: selectedPrompt.enabled,
    })
    setEditMetaOpen(true)
  }

  const handleUpdatePromptMeta = async () => {
    if (!selectedKey || !editMetaForm.displayName.trim()) return
    setBusy('update-meta')
    setError('')
    setNotice('')
    try {
      await promptApi.updatePrompt(selectedKey, editMetaForm)
      setEditMetaOpen(false)
      setNotice(`Đã cập nhật thông tin prompt "${selectedKey}".`)
      await loadPrompts()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không thể cập nhật thông tin prompt.')
    } finally {
      setBusy('')
    }
  }

  const handleDeletePrompt = () => {
    if (!selectedKey) return
    Modal.confirm({
      title: `Xóa prompt "${selectedKey}"?`,
      content: 'Thao tác sẽ xóa prompt cùng toàn bộ lịch sử phiên bản và các lượt chạy thử của nó. Không thể hoàn tác.',
      okText: 'Xóa prompt',
      okButtonProps: { danger: true },
      cancelText: 'Hủy',
      onOk: async () => {
        setBusy('delete-prompt')
        setError('')
        try {
          await promptApi.deletePrompt(selectedKey)
          setNotice(`Đã xóa prompt "${selectedKey}".`)
          setSelectedKey('')
          await loadPrompts()
        } catch (e) {
          setError(e instanceof Error ? e.message : 'Không thể xóa prompt.')
        } finally {
          setBusy('')
        }
      },
    })
  }

  return (
    <section className="aiops-panel aiops-prompt-workspace">
      <div className="aiops-panel-head">
        <div>
          <h2>Quản lý Prompt động</h2>
          <small>
            Xem, sửa và áp dụng prompt AI mà không cần sửa mã nguồn hay khởi động lại dịch vụ.
          </small>
        </div>
        <Space wrap>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setCreateOpen(true)}
          >
            Tạo Prompt mới
          </Button>
          <Input
            placeholder="Tìm mã prompt, tên hiển thị..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onPressEnter={() => void loadPrompts()}
            style={{ width: 220 }}
            allowClear
          />
          <Select
            value={featureFilter}
            onChange={setFeatureFilter}
            style={{ width: 195 }}
            options={[
              { value: 'ALL', label: 'Tất cả tính năng' },
              ...FEATURE_OPTIONS,
            ]}
          />
        </Space>
      </div>

      {error && <Alert type="error" showIcon message={error} closable onClose={() => setError('')} style={{ marginBottom: 12 }} />}
      {notice && <Alert type="success" showIcon message={notice} closable onClose={() => setNotice('')} style={{ marginBottom: 12 }} />}

      {loading && prompts.length === 0 ? (
        <div className="aiops-loading"><Spin /></div>
      ) : (
        <div className="aiops-prompt-layout">
          {/* Trái: Danh sách Prompt */}
          <div className="aiops-prompt-list">
            {prompts.map((p) => (
              <button
                key={p.promptKey}
                type="button"
                className={`aiops-prompt-item${p.promptKey === selectedKey ? ' is-selected' : ''}`}
                onClick={() => setSelectedKey(p.promptKey)}
              >
                <div className="aiops-prompt-item-top">
                  <strong>{p.displayName}</strong>
                  <Tag color="green">v{p.activeVersionNumber ?? 1} · Đang dùng</Tag>
                </div>
                <code className="aiops-prompt-key" title={p.promptKey}>{p.promptKey}</code>
                <small className="aiops-prompt-meta">
                  <PromptRuntimeModelDisplay prompt={p} /> · {p.totalVersions} phiên bản
                  {p.avgLatencyMs ? ` · ${Math.round(p.avgLatencyMs)}ms` : ''}
                </small>
              </button>
            ))}
          </div>

          {/* Phải: Thông tin và nội dung prompt */}
          {selectedPrompt ? (
            <div className="aiops-prompt-detail">
              <div className="aiops-prompt-detail-head">
                <div className="aiops-prompt-title-row">
                  <div className="aiops-prompt-title-group">
                    <h3>{selectedPrompt.displayName}</h3>
                    <Tag color="blue">{PROMPT_TYPE_LABEL[selectedPrompt.promptType] ?? selectedPrompt.promptType}</Tag>
                    <Tag><PromptRuntimeModelDisplay prompt={selectedPrompt} /></Tag>
                  </div>
                  {selectedPrompt.description && (
                    <p className="aiops-prompt-desc">{selectedPrompt.description}</p>
                  )}
                </div>

                <div className="aiops-prompt-toolbar">
                  <Space size={8}>
                    <Button
                      size="small"
                      icon={<EditOutlined />}
                      onClick={handleOpenEditMeta}
                    >
                      Sửa thông tin
                    </Button>
                    <Button
                      size="small"
                      danger
                      icon={<DeleteOutlined />}
                      loading={busy === 'delete-prompt'}
                      onClick={handleDeletePrompt}
                    >
                      Xóa
                    </Button>
                  </Space>
                </div>
              </div>

              <PromptContentEditor
                key={selectedPrompt.promptKey}
                prompt={selectedPrompt}
                onChanged={loadPrompts}
                onNotice={setNotice}
                onError={setError}
              />
            </div>
          ) : (
            <Empty description="Chọn một prompt trong danh sách bên trái." />
          )}
        </div>
      )}

      <Modal
        open={createOpen}
        title="Tạo Prompt mới"
        onCancel={() => setCreateOpen(false)}
        onOk={() => void handleCreatePrompt()}
        okText="Tạo Prompt"
        cancelText="Hủy"
        confirmLoading={busy === 'create-prompt'}
        width={680}
      >
        <div className="aiops-form-stack">
          <label>
            Mã Prompt (duy nhất, chữ thường)
            <Input
              placeholder="Ví dụ: weather.risk.explanation"
              value={createForm.promptKey}
              onChange={(e) => setCreateForm((f) => ({ ...f, promptKey: e.target.value }))}
            />
          </label>
          <label>
            Tên hiển thị
            <Input
              placeholder="Ví dụ: Tư vấn thời tiết — Giải thích rủi ro bay"
              value={createForm.displayName}
              onChange={(e) => setCreateForm((f) => ({ ...f, displayName: e.target.value }))}
            />
          </label>
          <Space wrap style={{ width: '100%' }}>
            <label style={{ flex: 1 }}>
              Tính năng AI
              <Select
                value={createForm.feature}
                onChange={(feature) => setCreateForm((f) => ({ ...f, feature }))}
                options={[
                  ...FEATURE_OPTIONS,
                  { value: 'CUSTOM', label: 'Tùy chỉnh (CUSTOM)' },
                ]}
              />
            </label>
            <label style={{ flex: 1 }}>
              Loại Prompt
              <Select
                value={createForm.promptType}
                onChange={(promptType) => setCreateForm((f) => ({ ...f, promptType }))}
                options={PROMPT_TYPE_OPTIONS}
              />
            </label>
            <label style={{ flex: 1 }}>
              Model liên kết
              <Input
                value={createForm.modelBinding}
                onChange={(e) => setCreateForm((f) => ({ ...f, modelBinding: e.target.value }))}
              />
            </label>
          </Space>
          <label>
            Mô tả
            <Input
              value={createForm.description}
              onChange={(e) => setCreateForm((f) => ({ ...f, description: e.target.value }))}
            />
          </label>
          <label>
            Nội dung Prompt (hỗ trợ biến {'{{variable}}'})
            <Input.TextArea
              rows={6}
              value={createForm.templateContent}
              onChange={(e) => setCreateForm((f) => ({ ...f, templateContent: e.target.value }))}
              className="aiops-prompt-editor aiops-prompt-editor--compact"
            />
          </label>
        </div>
      </Modal>

      <Modal
        open={editMetaOpen}
        title={`Sửa thông tin Prompt · ${selectedKey}`}
        onCancel={() => setEditMetaOpen(false)}
        onOk={() => void handleUpdatePromptMeta()}
        okText="Lưu thông tin"
        cancelText="Hủy"
        confirmLoading={busy === 'update-meta'}
      >
        <div className="aiops-form-stack">
          <label>
            Tên hiển thị
            <Input
              value={editMetaForm.displayName}
              onChange={(e) => setEditMetaForm((f) => ({ ...f, displayName: e.target.value }))}
            />
          </label>
          <label>
            Mô tả
            <Input.TextArea
              rows={2}
              value={editMetaForm.description}
              onChange={(e) => setEditMetaForm((f) => ({ ...f, description: e.target.value }))}
            />
          </label>
          {selectedPrompt && isChecklistVisionPrompt(selectedPrompt) ? (
            <div>
              <PromptRuntimeModelDisplay prompt={selectedPrompt} />
              <p>
                Nhà cung cấp và mô hình được quản lý bằng cấu hình hệ thống, không thay đổi tại đây.
              </p>
            </div>
          ) : (
            <label>
              Model liên kết
              <Input
                value={editMetaForm.modelBinding}
                onChange={(e) => setEditMetaForm((f) => ({ ...f, modelBinding: e.target.value }))}
              />
            </label>
          )}
          <label>
            Trạng thái kích hoạt
            <Select
              value={editMetaForm.enabled ? 'ENABLED' : 'DISABLED'}
              onChange={(v) => setEditMetaForm((f) => ({ ...f, enabled: v === 'ENABLED' }))}
              options={[
                { value: 'ENABLED', label: 'Đang bật' },
                { value: 'DISABLED', label: 'Tạm tắt' },
              ]}
            />
          </label>
        </div>
      </Modal>
    </section>
  )
}
