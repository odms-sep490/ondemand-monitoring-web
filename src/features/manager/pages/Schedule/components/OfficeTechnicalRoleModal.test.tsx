import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { staffLicenseApi } from '../../../../staff/api/staffLicenseApi'
import { OfficeTechnicalRoleModal } from './OfficeTechnicalRoleModal'

const STAFF = [
  { id: 'staff-1', fullName: 'Nguyễn Văn Kỹ Thuật', email: 'kt@example.test' },
  { id: 'staff-2', fullName: 'Trần Thị Phi Công', email: 'pc@example.test' },
]

describe('OfficeTechnicalRoleModal', () => {
  it('assigns standalone TECHNICAL role without waiting for a mission', async () => {
    const createSpy = vi.spyOn(staffLicenseApi, 'create').mockResolvedValue({
      id: 'lic-new-1',
      userId: 'staff-2',
      staffName: 'Trần Thị Phi Công',
      licenseType: 'TECHNICAL',
      licenseNumber: 'TECH-OFF-1',
      licenseName: 'Chứng nhận Kỹ thuật bảo trì UAV',
      issuingAuthority: 'OnDemand Monitor Operations',
      issuedDate: '2026-11-28',
      expiryDate: null,
      licenseStatus: 'ACTIVE',
      verificationStatus: 'PENDING',
      verifiedByName: null,
      verifiedAt: null,
      documentFileName: null,
      notes: null,
      demoRecord: false,
    })
    const verifySpy = vi.spyOn(staffLicenseApi, 'verify').mockResolvedValue({} as never)
    const onChanged = vi.fn()

    render(
      <OfficeTechnicalRoleModal
        open={true}
        onClose={() => {}}
        staff={STAFF as never}
        qualifiedTechnicals={[
          { id: 'staff-1', fullName: 'Nguyễn Văn Kỹ Thuật', email: 'kt@example.test', qualificationSource: 'TECHNICAL_LICENSE' },
        ]}
        lang="vi"
        onChanged={onChanged}
      />,
    )

    expect(screen.getByText('Kỹ thuật bảo trì')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Gán Kỹ thuật/i }))

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'staff-2',
          licenseType: 'TECHNICAL',
          licenseStatus: 'ACTIVE',
        }),
      )
      expect(verifySpy).toHaveBeenCalledWith('lic-new-1', 'VERIFIED', expect.any(String))
      expect(onChanged).toHaveBeenCalledTimes(1)
    })
  })
})
