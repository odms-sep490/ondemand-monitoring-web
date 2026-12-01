import { expect, it } from 'vitest'
import {
  deliveryQuantity,
  type DeliveryQuantityContext,
} from './deliveryQuantity'
import type { ChecklistDeliveryAsset, ManagerChecklistDelivery } from './api'
const image = (id: string, key = id): ChecklistDeliveryAsset => ({
  mediaAssetId: id,
  contentKey: key,
  type: 'IMAGE',
  fileName: id,
  roundEvidenceId: null,
  size: 1,
  capturedAt: null,
  missionId: 'm',
  missionCode: 'MS',
  url: null,
  urlExpiresAt: null,
  accessReason: null,
  changeType: null,
})
function row(
  id: string,
  images: number,
  videos: number,
  assets: ChecklistDeliveryAsset[],
) {
  const item: ManagerChecklistDelivery['checklists'][number] = {
    orderChecklistItemId: id,
    title: id,
    minimumImageCount: images,
    minimumVideoCount: videos,
    minimumEvidenceCount: images + videos,
    requiredEvidenceType: videos ? 'VIDEO' : 'IMAGE',
    eligibleMedia: assets,
    currentBundle: [],
  }
  return { item, selectedAssets: assets }
}
it('blocks four unique photos shared across a four-photo and a one-photo checklist', () => {
  const result = deliveryQuantity([
    row('photos', 4, 0, [image('1'), image('2'), image('3'), image('4')]),
    row('detail', 1, 0, [image('1')]),
    row('video', 0, 1, [{ ...image('v'), type: 'VIDEO' }]),
  ])
  expect(result).toMatchObject({
    ready: false,
    requiredImages: 5,
    distinctImages: 4,
    missingImages: 1,
    missingVideos: 0,
  })
})
it('allows shared evidence when enough extra distinct files can cover every checklist', () => {
  expect(
    deliveryQuantity([
      row('a', 1, 0, [image('1'), image('2')]),
      row('b', 1, 0, [image('1')]),
    ]).ready,
  ).toBe(true)
})
it('counts equal content once even with different media ids and does not treat duplicate references as additional files', () => {
  expect(
    deliveryQuantity([
      row('a', 2, 0, [image('1', 'same'), image('2', 'same')]),
    ]),
  ).toMatchObject({ ready: false, distinctImages: 1, missingImages: 1 })
})
it('does not use unrelated surplus to hide a shortfall in an overlapping group', () => {
  expect(
    deliveryQuantity([
      row('a', 1, 0, [image('1')]),
      row('b', 1, 0, [image('1')]),
      row('c', 1, 0, [image('2'), image('3')]),
    ]).ready,
  ).toBe(false)
})
it('enforces video quantities independently', () => {
  expect(
    deliveryQuantity([row('video', 0, 1, [image('1'), image('2')])]),
  ).toMatchObject({ ready: false, missingVideos: 1 })
})
it('includes prior published scopes and the whole order floor from the backend', () => {
  const context: DeliveryQuantityContext = {
    requirements: [
      { checklistId: 'a', images: 1, videos: 0, total: 1 },
      { checklistId: 'b', images: 1, videos: 0, total: 1 },
    ],
    fixedSelections: { a: [{ key: '1', type: 'IMAGE' }] },
    minimumImages: 3,
    minimumVideos: 0,
  }
  expect(
    deliveryQuantity([row('b', 1, 0, [image('1')])], context),
  ).toMatchObject({ ready: false, missingImages: 2 })
  expect(
    deliveryQuantity([row('b', 1, 0, [image('2'), image('3')])], context).ready,
  ).toBe(true)
})
