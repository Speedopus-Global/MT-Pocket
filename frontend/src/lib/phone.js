/**
 * Auto-format a phone number to standard international E.164 format.
 * If 10 digits are provided without a country code, defaults to India (+91).
 */
export function formatToE164(phone) {
  if (!phone) return '';
  let clean = String(phone).trim().replace(/[\s\-()]/g, '');
  if (!clean) return '';
  if (clean.startsWith('+')) {
    return clean;
  }
  // Strip leading 0 if present (e.g., 09876543210 -> 9876543210)
  if (clean.startsWith('0')) {
    clean = clean.substring(1);
  }
  // 10 digits -> +91XXXXXXXXXX
  if (/^\d{10}$/.test(clean)) {
    return `+91${clean}`;
  }
  // 12 digits starting with 91 -> +91XXXXXXXXXX
  if (/^91\d{10}$/.test(clean)) {
    return `+${clean}`;
  }
  return `+${clean}`;
}
