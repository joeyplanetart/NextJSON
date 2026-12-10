import { expect, test } from 'bun:test'
import { countries, formatAddress, generateAddresses, generateUuid } from './testData'

test('generates UUID v4 values', () => {
  const first = generateUuid()
  expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  expect(generateUuid()).not.toBe(first)
})

test('generates two formatted shipping samples for each country', () => {
  const addresses = generateAddresses()
  expect(addresses).toHaveLength(10)
  expect(new Set(addresses.map(address => address.id)).size).toBe(10)
  for (const country of countries) {
    const items = addresses.filter(address => address.country === country.code)
    expect(items).toHaveLength(2)
    for (const item of items) {
      expect(item.name).toBeTruthy()
      expect(item.line1).toBeTruthy()
      expect(item.city).toBeTruthy()
      expect(formatAddress(item)).toContain(country.label)
      if (country.regionLabel) expect(item.region).toBeTruthy()
      if (country.code === 'US' || country.code === 'FR') expect(item.postalCode).toMatch(/^\d{5}$/)
      if (country.code === 'AU') expect(item.postalCode).toMatch(/^\d{4}$/)
      if (country.code === 'UK') expect(item.postalCode).toMatch(/^[A-Z]{1,2}\d[A-Z]? \d[A-Z]{2}$/)
      if (country.code === 'CA') expect(item.postalCode).toMatch(/^[A-Z]\d[A-Z] \d[A-Z]\d$/)
    }
  }
})

test('regenerating gives a new batch', () => {
  const first = generateAddresses()
  const second = generateAddresses()
  expect(second.map(address => address.id)).not.toEqual(first.map(address => address.id))
})
