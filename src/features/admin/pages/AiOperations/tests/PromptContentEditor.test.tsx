import '@ant-design/v5-patch-for-react-19'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { promptApi, type PromptSummaryView, type PromptVersionView } from '../../../api/promptApi'
import { PromptContentEditor } from '../PromptContentEditor'

vi.mock('../../../api/promptApi', () => ({
  promptApi: {
    listVersions: vi.fn(),
    createDraft: vi.fn(),
    approveVersion: vi.fn(),
    activateVersion: vi.fn(),
  },
}))

const prompt = { promptKey: 'order.system', variableSchema: [] } as unknown as PromptSummaryView
const active = {
  id: 'v1',
  versionNumber: 1,
  status: 'ACTIVE',
  templateContent: 'Nội dung cũ',
} as PromptVersionView
const draft = { ...active, id: 'v2', versionNumber: 2, status: 'DRAFT', templateContent: 'Nội dung mới' }

const onError = vi.fn()

function renderEditor() {
  render(
    <PromptContentEditor
      prompt={prompt}
      onChanged={vi.fn().mockResolvedValue(undefined)}
      onNotice={vi.fn()}
      onError={onError}
    />,
  )
}

async function editContent() {
  const editor = await screen.findByRole('textbox', { name: 'Nội dung prompt' })
  expect(editor).toHaveProperty('value', 'Nội dung cũ')
  fireEvent.change(editor, { target: { value: 'Nội dung mới' } })
}

describe('PromptContentEditor', () => {
  beforeEach(() => {
    vi.mocked(promptApi.listVersions).mockResolvedValue([active])
    vi.mocked(promptApi.createDraft).mockResolvedValue(draft)
  })

  afterEach(() => {
    cleanup()
    vi.clearAllMocks()
  })

  it('saves an edit as a draft without activating it', async () => {
    renderEditor()
    await editContent()
    fireEvent.click(screen.getByRole('button', { name: /Lưu bản nháp/ }))

    await waitFor(() =>
      expect(promptApi.createDraft).toHaveBeenCalledWith('order.system', {
        templateContent: 'Nội dung mới',
        changeSummary: undefined,
        parentVersionId: 'v1',
      }),
    )
    expect(promptApi.activateVersion).not.toHaveBeenCalled()
  })

  it('creates, approves and activates the edit after confirmation', async () => {
    renderEditor()
    await editContent()
    fireEvent.click(screen.getByRole('button', { name: /Áp dụng/ }))
    fireEvent.click(await screen.findByRole('button', { name: 'Áp dụng ngay' }))

    await waitFor(() =>
      expect(promptApi.activateVersion).toHaveBeenCalledWith('order.system', 'v2', expect.any(String)),
    )
    expect(promptApi.approveVersion).toHaveBeenCalledWith('order.system', 'v2')
  })
})
