import { expect, it } from 'vitest'
import { nextObjectName } from './objectName'

it('uses only name collisions to number newly drawn objects', () => {
  const objects = [{ name: 'Sân thể thao' }, { name: 'Sân thể thao 2' }]
  expect(nextObjectName('Nhà và công trình', objects)).toBe('Nhà và công trình')
  expect(nextObjectName('Sân thể thao', objects)).toBe('Sân thể thao 3')
  expect(
    nextObjectName('Sân thể thao', [
      { name: ' SÂN THỂ THAO ' },
      { name: 'Sân thể thao 3' },
    ]),
  ).toBe('Sân thể thao 2')
})
