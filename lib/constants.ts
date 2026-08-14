// The family's primary bank account (used for close-and-transfer flows,
// default institution when adding a new Bank Account entry, etc).
export const PRIMARY_BANK_INSTITUTION = 'HDFC Bank';

// Common institutions, offered as a <datalist> for Bank Account entries.
// HDFC Bank is first since it's this family's primary bank everywhere.
export const COMMON_BANK_INSTITUTIONS = [
  'HDFC Bank',
  'SBI',
  'ICICI Bank',
  'Kotak Mahindra Bank',
  'Axis Bank',
  'Bank of Baroda',
  'Bank of Maharashtra',
];
