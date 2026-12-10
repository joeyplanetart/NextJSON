export type CountryCode = 'US' | 'UK' | 'AU' | 'CA' | 'FR'
export interface ShipAddress {
  id: string
  country: CountryCode
  name: string
  line1: string
  city: string
  region: string
  postalCode: string
}

export const countries: { code: CountryCode; label: string; flag: string; regionLabel: string; postalLabel: string }[] = [
  { code: 'US', label: 'United States', flag: '🇺🇸', regionLabel: 'State', postalLabel: 'ZIP Code' },
  { code: 'UK', label: 'United Kingdom', flag: '🇬🇧', regionLabel: '', postalLabel: 'Postcode' },
  { code: 'AU', label: 'Australia', flag: '🇦🇺', regionLabel: 'State', postalLabel: 'Postcode' },
  { code: 'CA', label: 'Canada', flag: '🇨🇦', regionLabel: 'Province', postalLabel: 'Postal Code' },
  { code: 'FR', label: 'France', flag: '🇫🇷', regionLabel: '', postalLabel: 'Code postal' },
]

const names = ['Alex Morgan', 'Taylor Brooks', 'Jordan Ellis', 'Casey Parker', 'Jamie Reed', 'Morgan Hayes', 'Riley Bennett', 'Avery Collins']
const frenchNames = ['Camille Martin', 'Alexandre Bernard', 'Léa Dubois', 'Hugo Laurent', 'Manon Petit', 'Louis Moreau']
const streets = ['Maple', 'Cedar', 'Oak', 'Willow', 'Birch', 'River', 'Garden', 'Meadow', 'Hill', 'Lake']
const frenchStreets = ['des Lilas', 'des Érables', 'du Jardin', 'des Tilleuls', 'des Fleurs', 'de la Prairie']
const places = {
  US: [ ['New York', 'NY', '10001'], ['San Francisco', 'CA', '94103'], ['Austin', 'TX', '78701'], ['Chicago', 'IL', '60601'] ],
  UK: [ ['London', '', 'SW1A'], ['Manchester', '', 'M1'], ['Edinburgh', '', 'EH1'], ['Bristol', '', 'BS1'] ],
  AU: [ ['Sydney', 'NSW', '2000'], ['Melbourne', 'VIC', '3000'], ['Brisbane', 'QLD', '4000'], ['Perth', 'WA', '6000'] ],
  CA: [ ['Toronto', 'ON', 'M5V'], ['Vancouver', 'BC', 'V6B'], ['Montréal', 'QC', 'H2X'], ['Calgary', 'AB', 'T2P'] ],
  FR: [ ['Paris', '', '75001'], ['Lyon', '', '69001'], ['Marseille', '', '13001'], ['Bordeaux', '', '33000'] ],
} satisfies Record<CountryCode, string[][]>

function randomInt(max: number): number {
  const limit = Math.floor(0x100000000 / max) * max
  const bytes = new Uint32Array(1)
  do { crypto.getRandomValues(bytes) } while (bytes[0] >= limit)
  return bytes[0] % max
}
const choose = <T,>(items: readonly T[]): T => items[randomInt(items.length)]
const letter = () => choose('ABDEFGHJLNPQRSTUWXYZ'.split(''))

export const generateUuid = (): string => crypto.randomUUID()

export function generateAddresses(): ShipAddress[] {
  const result: ShipAddress[] = []
  for (const { code } of countries) {
    for (let index = 0; index < 2; index++) {
      const [city, region, baseCode] = places[code][randomInt(places[code].length)]
      const street = choose(streets)
      const streetNumber = 10 + randomInt(890)
      const line1 = code === 'FR' ? `${streetNumber} rue ${choose(frenchStreets)}` : `${streetNumber} ${street} ${code === 'UK' ? 'Road' : code === 'AU' ? 'Street' : 'Lane'}`
      const postalCode = code === 'UK' ? `${baseCode} ${1 + randomInt(9)}${letter()}${letter()}` : code === 'CA' ? `${baseCode} ${randomInt(10)}${letter()}${randomInt(10)}` : baseCode
      result.push({ id: crypto.randomUUID(), country: code, name: choose(code === 'FR' ? frenchNames : names), line1, city, region, postalCode })
    }
  }
  return result
}

export function formatAddress(address: ShipAddress): string {
  const locality = address.country === 'US' ? `${address.city}, ${address.region} ${address.postalCode}`
    : address.country === 'CA' ? `${address.city} ${address.region}  ${address.postalCode}`
    : address.country === 'AU' ? `${address.city.toUpperCase()} ${address.region} ${address.postalCode}`
    : address.country === 'FR' ? `${address.postalCode} ${address.city.toUpperCase()}`
    : `${address.city.toUpperCase()}\n${address.postalCode}`
  return `${address.name}\n${address.line1}\n${locality}\n${countries.find(item => item.code === address.country)?.label}`
}
