import { afterEach, it, expect } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { setLanguage } from '../i18n'
import { setHttpTransport, resetHttpTransport } from '../api/httpClient'
import { ScopeOffers } from './ScopeOffers'
afterEach(() => {
  cleanup()
  resetHttpTransport()
})
it('opens a read-only previous version without replacing the current confirmation', async () => {
  setLanguage('vi')
  setHttpTransport(async (url) => {
    const old = String(url).includes('offer=past')
    return Response.json({
      success: true,
      data: {
        id: old ? 'past' : 'now',
        previousId: old ? null : 'past',
        status: old ? 'WITHDRAWN' : 'CONFIRMED',
        number: old ? 1 : 2,
        version: 1,
        submitted: [],
        drafts: [],
        live: false,
        changes: [
          {
            field: 'a',
            label: old ? 'Bản cũ' : 'Bản mới',
            original: 'Old',
            proposed: 'Next',
            reason: 'Survey',
          },
        ],
      },
    })
  })
  render(<ScopeOffers id="order" manager={false} />)
  fireEvent.click(screen.getByText('Phương án phạm vi'))
  await screen.findByText('Tải xác nhận PDF')
  fireEvent.click(screen.getByText('Xem bản trước'))
  await screen.findByText('Bản cũ')
  expect(screen.getByText(/Hiện tại · V2 · Bản mới/)).toBeTruthy()
  expect(screen.queryByText('Tải xác nhận PDF')).toBeNull()
  fireEvent.click(screen.getByText('Quay lại bản hiện tại'))
  expect(screen.getByText('Tải xác nhận PDF')).toBeDefined()
  expect(screen.queryByText('Gửi phản hồi')).toBeNull()
})
it('drops inherited child approvals on a parent objection and keeps unrelated choices', async () => {
  setLanguage('vi')
  const fields = ['Địa chỉ', 'Tên nhà', 'Tên sân']
  const reusable = fields.slice(1).map((field) => ({
    field,
    decision: 'ACCEPT',
    note: '',
    sourceOffer: 'past',
  }))
  setHttpTransport(async () =>
    Response.json({
      success: true,
      data: {
        id: 'current',
        number: 2,
        status: 'OPEN',
        live: true,
        submitted: [],
        drafts: [],
        reusable,
        dependencies: {
          'Tên nhà': { parents: ['Địa chỉ'], fingerprint: 'new' },
        },
        changes: fields.map((field) => ({
          field,
          label: field,
          original: 'A',
          proposed: 'B',
          reason: 'Survey',
        })),
      },
    }),
  )
  render(<ScopeOffers id="o" manager={false} />)
  fireEvent.click(screen.getByText('Phương án phạm vi'))
  fireEvent.click(await screen.findByText(/Dùng lại các mục đã đồng ý/))
  const house = screen.getByLabelText('Tên nhà') as HTMLSelectElement
  expect(house.value).toBe('ACCEPT')
  fireEvent.change(screen.getByLabelText('Địa chỉ'), {
    target: { value: 'CHANGE' },
  })
  expect(house.value).toBe('')
  expect((screen.getByLabelText('Tên sân') as HTMLSelectElement).value).toBe(
    'ACCEPT',
  )
  expect(screen.getByText(/Không thể dùng lại đồng ý cũ/)).toBeTruthy()
  expect(screen.queryByText('Dùng lại đồng ý từ V1')).toBeNull()
  fireEvent.change(screen.getByLabelText('Địa chỉ'), {
    target: { value: 'ACCEPT' },
  })
  expect(house.value).toBe('')
  expect(screen.getByText('Dùng lại đồng ý từ V1')).toBeTruthy()
})
it('compares older customer replies and confirmations without carrying consent forward', async () => {
  setLanguage('vi')
  setHttpTransport(async (url) => {
    const key = new URL(String(url), 'http://localhost').searchParams.get(
      'offer',
    )
    return Response.json({
      success: true,
      data: {
        id: key ?? 'current',
        number: key === 'signed' ? 1 : key ? 2 : 4,
        previousId: 'withdrawn',
        lastRespondedId: 'sent',
        lastConfirmedId: 'signed',
        status: key === 'signed' ? 'CONFIRMED' : key ? 'CHANGES' : 'OPEN',
        submitted: [],
        drafts: [],
        live: !key,
        changes: [
          {
            field: 'a',
            label: key ?? 'Địa chỉ',
            original: 'A',
            proposed: 'B',
            reason: 'Survey',
          },
        ],
      },
    })
  })
  render(<ScopeOffers id="order" manager={false} />)
  fireEvent.click(screen.getByText('Phương án phạm vi'))
  fireEvent.click(await screen.findByText('So với lần khách phản hồi gần nhất'))
  await screen.findByText('sent')
  fireEvent.click(screen.getByText('Quay lại bản hiện tại'))
  fireEvent.click(screen.getByText('So với bản đã xác nhận'))
  await screen.findByText(/Bản xác nhận này chỉ để đối chiếu/)
  expect(screen.queryByRole('checkbox')).toBeNull()
  fireEvent.click(screen.getByText('Quay lại bản hiện tại'))
  expect((screen.getByLabelText('Địa chỉ') as HTMLSelectElement).value).toBe('')
})
it('requires an explicit deadline before offering the unchanged scope', async () => {
  setLanguage('vi')
  let posts = 0
  setHttpTransport(async (_, init) => {
    if (init?.body) posts++
    return Response.json({ success: true, data: null })
  })
  render(
    <ScopeOffers
      id="o"
      manager
      publish={{ scope: 'scope', draft: null, version: 0, unchanged: true }}
    />,
  )
  fireEvent.click(screen.getByText('Đề nghị giữ nguyên phạm vi'))
  const publish = await screen.findByRole('button', {
    name: 'Xác nhận phát hành',
  })
  expect(publish.hasAttribute('disabled')).toBe(true)
  expect(posts).toBe(0)
})
it('publishes the manager reply only when every objection has a public answer', async () => {
  setLanguage('vi')
  let sent: unknown
  setHttpTransport(async (_, init) => {
    if (init?.body) sent = JSON.parse(String(init.body))
    return Response.json({
      success: true,
      data: {
        id: 'v2',
        number: 2,
        status: 'CHANGES',
        submitted: [{ field: 'a', decision: 'CHANGE', note: 'Sai địa chỉ' }],
        drafts: [],
        changes: [{ field: 'a', label: 'Địa chỉ' }],
      },
    })
  })
  render(
    <ScopeOffers
      id="o"
      manager
      publish={{ scope: 's', draft: 'd', version: 3 }}
    />,
  )
  fireEvent.click(screen.getByText('Gửi phương án'))
  const reply = await screen.findByRole('textbox')
  fireEvent.change(screen.getByLabelText('Hạn phản hồi'), {
    target: { value: '2099-12-10T08:30' },
  })
  const send = screen.getByRole('button', {
    name: 'Xác nhận phát hành',
  }) as HTMLButtonElement
  expect(send.disabled).toBe(true)
  fireEvent.change(reply, { target: { value: ' Đã xác minh ' } })
  expect(send.disabled).toBe(false)
  fireEvent.click(send)
  await screen.findByText('V2')
  expect(sent).toMatchObject({
    respondingTo: 'v2',
    answers: [{ field: 'a', text: 'Đã xác minh' }],
  })
})
it('only reuses accepted replies by explicit choice, then still requires confirmation', async () => {
  setLanguage('vi')
  const prior = {
    field: 'a',
    decision: 'ACCEPT',
    note: 'Đúng',
    sourceOffer: 'past',
  }
  let votes: unknown[] = []
  setHttpTransport(async (_, init) => {
    if (init?.body) votes = JSON.parse(String(init.body)).votes
    return Response.json({
      success: true,
      data: {
        id: 'now',
        number: 3,
        status: 'OPEN',
        live: true,
        submitted: votes,
        drafts: [],
        reusable: votes.length ? [] : [prior],
        changes: [{ field: 'a', label: 'Địa chỉ' }],
      },
    })
  })
  render(<ScopeOffers id="o" manager={false} />)
  fireEvent.click(screen.getByText('Phương án phạm vi'))
  const reuse = await screen.findByText('Dùng lại đồng ý từ V2')
  expect((screen.getByLabelText('Địa chỉ') as HTMLSelectElement).value).toBe('')
  fireEvent.click(reuse)
  expect(votes).toEqual([])
  expect(
    (screen.getByText('Lưu nháp').closest('button') as HTMLButtonElement)
      .disabled,
  ).toBe(true)
  fireEvent.click(screen.getByText('Gửi phản hồi'))
  await screen.findByText('Kế thừa từ V2')
  expect(votes).toEqual([prior])
  expect(
    (
      screen.getByRole('button', {
        name: 'Xác nhận phạm vi',
      }) as HTMLButtonElement
    ).disabled,
  ).toBe(true)
})
it('requires deliberate acceptance for both the field and the final scope', async () => {
  setLanguage('vi')
  let decisions: unknown[] = []
  setHttpTransport(async (_, init) => {
    if (init?.body) decisions = JSON.parse(String(init.body)).votes
    return Response.json({
      success: true,
      data: {
        id: 'o',
        status: 'OPEN',
        number: 1,
        version: 0,
        submitted: decisions,
        drafts: [],
        live: true,
        statement: 'Xác nhận',
        changes: [
          { field: 'a', label: 'Địa chỉ', original: 'Old', proposed: 'New' },
        ],
      },
    })
  })
  render(<ScopeOffers id="order" manager={false} />)
  fireEvent.click(screen.getByText('Phương án phạm vi'))
  const input = await screen.findByLabelText('Địa chỉ')
  expect((input as HTMLSelectElement).value).toBe('')
  expect(screen.queryByText('Xác nhận phạm vi')).toBeNull()
  fireEvent.change(input, { target: { value: 'ACCEPT' } })
  fireEvent.click(screen.getByText('Gửi phản hồi'))
  const confirm = await screen.findByRole('button', {
    name: 'Xác nhận phạm vi',
  })
  expect((confirm as HTMLButtonElement).disabled).toBe(true)
  fireEvent.click(screen.getByRole('checkbox'))
  expect((confirm as HTMLButtonElement).disabled).toBe(false)
})
