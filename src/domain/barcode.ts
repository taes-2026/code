const GTIN_LENGTHS = [8, 12, 13, 14] as const

/**
 * Keeps only the digits of a scanned code and rejects values that cannot be a
 * GTIN (EAN-8, UPC-A, EAN-13 or GTIN-14).
 */
export function normalizeBarcode(value: string): string | null {
  const digits = value.replace(/\D/g, '')

  return digits.length >= 8 && digits.length <= 14 ? digits : null
}

/**
 * Validates the GTIN check digit. Public product databases are keyed by real
 * GTINs, so rejecting bad checksums filters out most camera misreads before we
 * make a network request.
 */
export function isValidGtin(value: string): boolean {
  const code = normalizeBarcode(value)

  if (!code || !(GTIN_LENGTHS as readonly number[]).includes(code.length)) return false

  const digits = Array.from(code, Number)
  const checkDigit = digits.pop()

  if (checkDigit === undefined) return false

  let sum = 0
  let weight = 3

  for (let index = digits.length - 1; index >= 0; index -= 1) {
    sum += (digits[index] ?? 0) * weight
    weight = weight === 3 ? 1 : 3
  }

  return (10 - (sum % 10)) % 10 === checkDigit
}
