import { describe, expect, it } from 'vitest'

import { createDefaultForm } from './draftStorage'
import { todayPlus } from './format'
import { validateStep, type ValidationMessages } from './validators'
import type { CoverageAreaGeometry } from './types'

const validCoverageArea: CoverageAreaGeometry = {
  type: 'Polygon' as const,
  coordinates: [
    [
      [106.69, 10.639],
      [106.692, 10.639],
      [106.692, 10.641],
      [106.69, 10.641],
      [106.69, 10.639],
    ],
  ],
}

const msg: ValidationMessages = {
  address: 'address',
  latitude: 'latitude',
  longitude: 'longitude',
  locationUnconfirmed: 'locationUnconfirmed',
  coverageArea: 'coverageArea',
  outsideZone: 'outside',
  serviceId: 'service',
  flightPurpose: 'flightPurpose',
  otherFlightPurpose: 'otherFlightPurpose',
  preferredDateFrom: 'from',
  preferredDateTooSoon: 'tooSoon',
  preferredDateTo: 'to',
  preferredDateOrder: 'order',
  preferredTimeId: 'time',
  deliverableTypeId: 'deliverable',
  termsAccepted: 'terms',
  altitudeM: 'altitude',
  siteContactPhone: 'phone',
  siteContactName: 'contactName',
  siteContactPhoneRequired: 'phoneRequired',
  accessNotes: 'accessNotes',
  permitStatus: (n) => `permit:${n}`,
  permitNumber: 'permitNumber',
  permitDocuments: 'permitDocuments',
  permitExpiresOn: 'permitExpiresOn',
  permitExpired: 'permitExpired',
  monitoringRelationship: 'monitoringRelationship',
  otherMonitoringRelationship: 'otherMonitoringRelationship',
  monitoringAuthorizationConfirmed: 'monitoringAuthorizationConfirmed',
  monitoringAuthorizationDocuments: 'monitoringAuthorizationDocuments',
}
const okLocation = { monitoringValid: true }
const withService = {
  ...createDefaultForm(),
  siteContactName: 'An',
  siteContactPhone: '0901234567',
  accessNotes: 'Cổng chính',
  serviceId: 's',
  monitoringRelationship: 'OWNER' as const,
  monitoringAuthorizationConfirmed: true,
  locationStatus: 'confirmed' as const,
  normalizedAddress: 'A',
  locationSource: 'search' as const,
  locationConfirmedAt: '2026-10-21T00:00:00.000Z',
  coverageAreaShape: 'POLYGON' as const,
  coverageArea: validCoverageArea,
}

describe('validateStep', () => {
  it('step 1 requires the service and the purpose', () => {
    expect(validateStep(1, { ...createDefaultForm(), flightPurpose: '' }, okLocation, msg)).toEqual({
      serviceId: 'service',
      flightPurpose: 'flightPurpose',
    })
    expect(validateStep(1, withService, okLocation, msg)).toEqual({})
    expect(validateStep(1, { ...withService, serviceId: '' }, okLocation, msg)).toEqual({
      serviceId: 'service',
    })
  })

  it('later steps stay blocked without a service', () => {
    expect(validateStep(2, { ...withService, serviceId: '' }, okLocation, msg)).toEqual({
      serviceId: 'service',
    })
    expect(validateStep(2, withService, okLocation, msg)).toEqual({})
  })

  it('requires details for each selected Other option', () => {
    expect(
      validateStep(
        1,
        {
          ...withService,
          flightPurpose: 'OTHER',
        },
        okLocation,
        msg,
      ),
    ).toMatchObject({
      otherFlightPurpose: 'otherFlightPurpose',
    })

    expect(
      validateStep(
        4,
        {
          ...withService,
          address: 'A',
          monitoringRelationship: 'OTHER',
        },
        okLocation,
        msg,
      ).otherMonitoringRelationship,
    ).toBe('otherMonitoringRelationship')
  })

  it('step 2 accepts a confirmed coordinate-only location and requires a valid area', () => {
    expect(validateStep(2, withService, okLocation, msg)).toEqual({})
    expect(validateStep(2, createDefaultForm(), okLocation, msg)).toEqual({
      serviceId: 'service',
          address: 'locationUnconfirmed',
      coverageArea: 'coverageArea',
    })
  })

  it('step 3 remains cumulative after the monitoring-content step', () => {
    expect(validateStep(3, withService, okLocation, msg)).toEqual({})
  })

  it('rejects an invalid or self-intersecting coverage polygon', () => {
    const selfIntersecting: CoverageAreaGeometry = {
      type: 'Polygon' as const,
      coordinates: [
        [
          [106.69, 10.64],
          [106.692, 10.642],
          [106.692, 10.64],
          [106.69, 10.642],
          [106.69, 10.64],
        ],
      ],
    }
    expect(
      validateStep(
        2,
        { ...withService, coverageArea: selfIntersecting },
        okLocation,
        msg,
      ).coverageArea,
    ).toBe('coverageArea')
  })

  it('step 2 rejects an address or GPS edit that has not been reconfirmed', () => {
    const form = {
      ...withService,
      address: 'A',
      locationStatus: 'stale' as const,
    }
    expect(validateStep(2, form, okLocation, msg).address).toBe(
      'locationUnconfirmed',
    )
  })

  it('step 2 reports an unconfirmed location, with a known blocked zone taking precedence', () => {
    const form = { ...withService, address: 'A' }
    expect(
      validateStep(
        2,
        form,
        { monitoringValid: false },
        msg,
      ).address,
    ).toBe('locationUnconfirmed')
  })

  it('step 2 rejects non-numeric coordinates', () => {
    const form = {
      ...withService,
      address: 'A',
      latitude: 'abc',
      longitude: 'x',
    }
    const errors = validateStep(2, form, okLocation, msg)
    expect(errors.latitude).toBe('latitude')
    expect(errors.longitude).toBe('longitude')
  })

  it('step 5 checks the date order and time window', () => {
    const form = {
      ...withService,
      address: 'A',
      preferredDateFrom: todayPlus(8),
      preferredDateTo: todayPlus(7),
    }
    expect(validateStep(5, form, okLocation, msg)).toEqual({
      preferredDateTo: 'order',
      preferredTimeId: 'time',
    })
  })

  it.each([
    [6, 'tooSoon'],
    [7, undefined],
    [8, undefined],
  ] as const)(
    'step 5 applies the seven-day boundary to dates %i days away',
    (daysAway, expectedError) => {
      const date = todayPlus(daysAway)
      const form = {
        ...withService,
        address: 'A',
        preferredDateFrom: date,
        preferredDateTo: date,
        preferredTimeId: 'pt',
      }
      expect(validateStep(5, form, okLocation, msg).preferredDateFrom).toBe(
        expectedError,
      )
    },
  )

  it('uses the configured advance notice for flight dates', () => {
    const form = {
      ...withService,
      address: 'A',
      minimumNoticeDays: 14,
      preferredDateFrom: todayPlus(10),
      preferredDateTo: todayPlus(14),
      preferredTimeId: 'pt',
    }
    expect(validateStep(5, form, okLocation, msg).preferredDateFrom).toBe('tooSoon')
    expect(validateStep(5, { ...form, preferredDateFrom: todayPlus(14) }, okLocation, msg).preferredDateFrom).toBeUndefined()
  })

  it('step 6 also requires a deliverable and passes for a complete form', () => {
    const base = { ...withService, address: 'A', preferredTimeId: 'pt' }
    expect(validateStep(6, base, okLocation, msg)).toEqual({
      deliverableTypeId: 'deliverable',
      termsAccepted: 'terms',
    })
    expect(
      validateStep(
        6,
        { ...base, deliverableTypeId: 'dt', termsAccepted: true },
        okLocation,
        msg,
      ),
    ).toEqual({})
  })

  it('requires monitoring authorization before leaving the location step', () => {
    const form = {
      ...withService,
      address: 'A',
      preferredTimeId: 'pt',
      deliverableTypeId: 'dt',
      monitoringRelationship: '' as const,
      monitoringAuthorizationConfirmed: false,
    }
    expect(validateStep(4, form, okLocation, msg)).toMatchObject({
      monitoringRelationship: 'monitoringRelationship',
      monitoringAuthorizationConfirmed: 'monitoringAuthorizationConfirmed',
    })
  })

  it('step 6 relies on automatic delivery defaults and still requires accepted terms', () => {
    const base = {
      ...withService,
      address: 'A',
      preferredTimeId: 'pt',
      deliverableTypeId: 'dt',
    }
    expect(validateStep(6, base, okLocation, msg)).toEqual({
      termsAccepted: 'terms',
    })
    expect(
      validateStep(
        6,
        {
          ...base,
          termsAccepted: true,
        },
        okLocation,
        msg,
      ),
    ).toEqual({})
  })

  it('step 4 validates altitude and contact phone', () => {
    const form = {
      ...withService,
      address: 'A',
      altitudeM: 200,
      siteContactPhone: 'abc',
    }
    expect(validateStep(4, form, okLocation, msg)).toEqual({
      altitudeM: 'altitude',
      siteContactPhone: 'phone',
    })
  })

  it('step 4 validates a permit only when the customer declares one', () => {
    const near = {
      ...withService,
      address: 'A',
      latitude: '10.8150',
      longitude: '106.6600',
      coverageArea: {
        type: 'Polygon' as const,
        coordinates: [[[106.659, 10.814], [106.661, 10.814], [106.661, 10.816],
          [106.659, 10.816], [106.659, 10.814]]] as [number, number][][],
      },
    }
    expect(validateStep(4, near, okLocation, msg)).toEqual({})
    expect(
      validateStep(
        4,
        { ...near, permitStatus: 'NEED_SUPPORT' },
        okLocation,
        msg,
      ),
    ).toEqual({})
    expect(
      validateStep(4, { ...near, permitStatus: 'HAVE_PERMIT' }, okLocation, msg)
        .permitNumber,
    ).toBe('permitNumber')
    // A number alone is not enough: the file and a validity date are required too.
    expect(
      validateStep(
        4,
        { ...near, permitStatus: 'HAVE_PERMIT', permitNumber: 'GP-1' },
        okLocation,
        msg,
      ),
    ).toEqual({
      permitDocuments: 'permitDocuments',
      permitExpiresOn: 'permitExpiresOn',
    })
    const file = {
      id: 'f',
      fileName: 'p.pdf',
      contentType: 'application/pdf',
      sizeBytes: 10,
      dataUrl: 'data:',
    }
    const complete = {
      ...near,
      permitStatus: 'HAVE_PERMIT' as const,
      permitNumber: 'GP-1',
      permitDocuments: [file],
      preferredDateTo: '2026-10-12',
    }
    expect(
      validateStep(
        4,
        { ...complete, permitExpiresOn: '2026-12-31' },
        okLocation,
        msg,
      ),
    ).toEqual({})
  })

  it('rejects a permit that expires before the flight date', () => {
    const file = {
      id: 'f',
      fileName: 'p.pdf',
      contentType: 'application/pdf',
      sizeBytes: 10,
      dataUrl: 'data:',
    }
    const form = {
      ...withService,
      address: 'A',
      latitude: '10.8150',
      longitude: '106.6600',
      permitStatus: 'HAVE_PERMIT' as const,
      permitNumber: 'GP-1',
      permitDocuments: [file],
      preferredDateTo: '2026-10-12',
      permitExpiresOn: '2026-10-11',
    }
    expect(validateStep(4, form, okLocation, msg).permitExpiresOn).toBe(
      'permitExpired',
    )
  })

  it('step 5 ignores removed advanced schedule choices', () => {
    const base = {
      ...withService,
      address: 'A',
      preferredDateFrom: todayPlus(7),
      preferredDateTo: todayPlus(9),
      preferredTimeId: 't',
    }
    expect(validateStep(5, base, okLocation, msg)).toEqual({})
  })
})
