export interface LocalAddress { interface: string; address: string; family: string }
export type IpLookupResult =
  | { scope: 'private'; ip: string }
  | { scope: 'public'; ip: string; type: string; country: string; countryCode: string; region: string; city: string; postal: string; latitude: number | null; longitude: number | null; isp: string; org: string; asn: number | null; timezone: string }
