import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, render, screen, fireEvent } from '@testing-library/react'
import { RequestPanel } from './RequestPanel'
import fixture from '../objectServices/draft-v2.fixture.json'
import type { BodyV2 } from '../objects/draft'

afterEach(cleanup)
function setup() {
  const base = fixture as unknown as BodyV2
  const body = {
    ...base,
    objects: [base.objects[0], { ...base.objects[0], id: 'two', name: 'Beta' }],
    preview: { tasks: [], advice: [], uncovered: [] },
    serviceNames: {},
  }
  const save = vi.fn()
  render(
    <RequestPanel body={body} tr={(vi) => vi} save={save} disabled={false} />,
  )
  return save
}
async function fill() {
  const button = await screen.findByRole('button', { name: 'Lưu yêu cầu' })
  expect(button).toBeDisabled()
  fireEvent.change(screen.getByLabelText(/Tên yêu cầu/), {
    target: { value: 'Kiểm tra mái' },
  })
  fireEvent.change(screen.getByLabelText(/Mô tả/), {
    target: { value: 'Kiểm tra phần mái bị hỏng' },
  })
  return button
}
it('keeps one original across objects and unknown quantities absent', async () => {
  const save = setup()
  fireEvent.click(screen.getByText('+ Thêm yêu cầu'))
  const button = await fill()
  expect(button).toBeDisabled()
  for (const select of screen.getAllByRole('combobox') as HTMLSelectElement[])
    fireEvent.change(select, { target: { value: select.options[1].value } })
  fireEvent.click(screen.getByRole('checkbox', { name: 'Số ảnh' }))
  fireEvent.click(button)
  const rows = save.mock.calls[0][0]
  expect(rows).toHaveLength(1)
  expect(rows[0].targets).toHaveLength(2)
  expect(rows[0].adviceFields).toEqual(['IMAGES'])
  expect(rows[0].images).toBeUndefined()
})
it('allows order advice without creating a work item', async () => {
  const save = setup()
  fireEvent.click(screen.getByText('Nhờ tư vấn'))
  fireEvent.click(await fill())
  expect(save).toHaveBeenCalledWith([
    expect.objectContaining({ kind: 'ADVICE', targets: [{ level: 'ORDER' }] }),
  ])
})

it.each(['WORK', 'ADVICE'])(
  'locks %s to the current application',
  async (kind) => {
    const base = fixture as unknown as BodyV2
    const app = base.serviceApplications[0]
    const scope = {
      objectId: app.objectId,
      applicationId: app.applicationId,
      otherCount: 0,
      otherWork: 0,
    }
    const save = vi.fn()
    render(
      <RequestPanel
        body={{
          ...base,
          preview: { tasks: [], advice: [], uncovered: [] },
          serviceNames: {},
        }}
        tr={(vi) => vi}
        disabled={false}
        save={save}
        scope={scope}
      />,
    )
    fireEvent.click(
      screen.getByText(
        kind === 'WORK' ? '+ Thêm yêu cầu bổ sung' : 'Nhờ tư vấn',
      ),
    )
    const button = await fill()
    expect(screen.queryByRole('combobox')).toBeNull()
    fireEvent.change(screen.getByLabelText(/Vị trí cần chú ý/), {
      target: { value: 'Tầng 2' },
    })
    fireEvent.click(button)
    expect(save.mock.calls[0][0][0]).toMatchObject({
      kind,
      location: 'Tầng 2',
      targets: [
        {
          level: 'SERVICE',
          objectId: app.objectId,
          applicationId: app.applicationId,
        },
      ],
    })
  },
)
