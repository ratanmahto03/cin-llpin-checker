// js/validator.js
// Pure validation, parsing & OCR auto-fix module — zero DOM dependencies.

import {
  STATE_CODES,
  COMPANY_TYPES,
  LISTING_STATUS,
  NIC_SECTORS,
} from './data.js';

const CIN_LENGTH = 21;
const MIN_YEAR = 1850;
const MAX_YEAR = new Date().getFullYear();

const TO_DIGIT_MAP = {
  O: '0',
  Q: '0',
  D: '0',
  I: '1',
  L: '1',
  Z: '2',
  S: '5',
  B: '8',
};

const TO_LETTER_MAP = {
  0: 'O',
  1: 'I',
  2: 'Z',
  5: 'S',
  8: 'B',
};

function fixDigits(str) {
  return str.replace(/[A-Z]/g, (ch) => TO_DIGIT_MAP[ch] ?? ch);
}

function fixLetters(str) {
  return str.replace(/[0-9]/g, (ch) => TO_LETTER_MAP[ch] ?? ch);
}

export function parseBulkInput(rawText) {
  if (!rawText) return [];
  return String(rawText)
    .split(/[\r\n,;]+/)
    .map((token) => normalizeId(token))
    .filter(Boolean);
}

export function normalizeId(raw) {
  return String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/[\s_]+/g, '');
}

function makeError({ field, start, end, found, expected, message }) {
  return { field, start, end, found, expected, message };
}

export function suggestFix(rawId) {
  const cleaned = normalizeId(rawId).replace(/[^A-Z0-9-]/g, '');
  const noHyphen = cleaned.replace(/-/g, '');
  const changes = [];

  if (cleaned !== String(rawId ?? '').trim().toUpperCase()) {
    changes.push('Removed extra spaces or symbols');
  }

  if (noHyphen.length === CIN_LENGTH) {
    const s1 = fixLetters(noHyphen.slice(0, 1));
    const s2 = fixDigits(noHyphen.slice(1, 6));
    const s3 = fixLetters(noHyphen.slice(6, 8));
    const s4 = fixDigits(noHyphen.slice(8, 12));
    const s5 = fixLetters(noHyphen.slice(12, 15));
    const s6 = fixDigits(noHyphen.slice(15, 21));

    const candidate = `${s1}${s2}${s3}${s4}${s5}${s6}`;

    if (candidate !== noHyphen) {
      changes.push('Fixed OCR character look-alikes (e.g., O↔0, I↔1)');
    }

    const recheck = validateCIN(candidate, { skipSuggest: true });
    if (recheck.isValid && candidate !== normalizeId(rawId)) {
      return {
        value: candidate,
        changes: changes.length ? changes : ['Normalized formatting'],
      };
    }
  }

  if (noHyphen.length === 7) {
    const prefix = fixLetters(noHyphen.slice(0, 3));
    const sequence = fixDigits(noHyphen.slice(3, 7));
    const candidate = `${prefix}-${sequence}`;

    if (!String(rawId ?? '').includes('-')) {
      changes.push('Inserted missing hyphen (AAA-1234)');
    }
    if (`${prefix}${sequence}` !== noHyphen) {
      changes.push('Fixed OCR character look-alikes (e.g., O↔0, I↔1)');
    }

    const recheck = validateLLPIN(candidate, { skipSuggest: true });
    if (recheck.isValid && candidate !== String(rawId ?? '').trim().toUpperCase()) {
      return {
        value: candidate,
        changes: changes.length ? changes : ['Normalized formatting'],
      };
    }
  }

  return null;
}

export function validateCIN(rawId, { skipSuggest = false } = {}) {
  const normalized = normalizeId(rawId);
  const errors = [];

  if (normalized.length !== CIN_LENGTH) {
    errors.push(
      makeError({
        field: 'Length',
        start: 1,
        end: Math.max(normalized.length, 1),
        found: `${normalized.length} char(s)`,
        expected: '21 characters',
        message: `Expected 21 characters, got ${normalized.length}.`,
      })
    );
  }

  const listing = normalized.slice(0, 1);
  if (listing && listing !== 'L' && listing !== 'U') {
    errors.push(
      makeError({
        field: 'Listing Status',
        start: 1,
        end: 1,
        found: listing,
        expected: '"L" (Listed) or "U" (Unlisted)',
        message: `Position 1: Invalid listing status "${listing}". Expected "L" or "U".`,
      })
    );
  }

  const nicCode = normalized.slice(1, 6);
  if (nicCode.length === 5 && !/^\d{5}$/.test(nicCode)) {
    const badIdx = nicCode.search(/\D/);
    errors.push(
      makeError({
        field: 'NIC Code',
        start: 2 + badIdx,
        end: 2 + badIdx,
        found: nicCode[badIdx],
        expected: 'Digit (0–9)',
        message: `Position ${2 + badIdx}: Non-digit "${nicCode[badIdx]}" in 5-digit NIC code ("${nicCode}").`,
      })
    );
  }

  const stateCode = normalized.slice(6, 8);
  if (stateCode.length === 2) {
    if (!/^[A-Z]{2}$/.test(stateCode)) {
      const badIdx = stateCode.search(/[^A-Z]/);
      errors.push(
        makeError({
          field: 'State / RoC Code',
          start: 7 + badIdx,
          end: 7 + badIdx,
          found: stateCode[badIdx],
          expected: 'Uppercase letter (A–Z)',
          message: `Position ${7 + badIdx}: Invalid character "${stateCode[badIdx]}" in state/RoC code ("${stateCode}").`,
        })
      );
    } else if (!STATE_CODES[stateCode]) {
      errors.push(
        makeError({
          field: 'State / RoC Code',
          start: 7,
          end: 8,
          found: stateCode,
          expected: 'Valid Indian State or MCA RoC code',
          message: `Positions 7–8: Unrecognized state/RoC code "${stateCode}".`,
        })
      );
    }
  }

  const yearStr = normalized.slice(8, 12);
  let year = null;
  if (yearStr.length === 4) {
    if (!/^\d{4}$/.test(yearStr)) {
      const badIdx = yearStr.search(/\D/);
      errors.push(
        makeError({
          field: 'Incorporation Year',
          start: 9 + badIdx,
          end: 9 + badIdx,
          found: yearStr[badIdx],
          expected: 'Digit (0–9)',
          message: `Position ${9 + badIdx}: Non-digit "${yearStr[badIdx]}" in year ("${yearStr}").`,
        })
      );
    } else {
      year = Number(yearStr);
      if (year < MIN_YEAR || year > MAX_YEAR) {
        errors.push(
          makeError({
            field: 'Incorporation Year',
            start: 9,
            end: 12,
            found: yearStr,
            expected: `${MIN_YEAR}–${MAX_YEAR}`,
            message: `Positions 9–12: Incorporation year ${year} is out of valid range (${MIN_YEAR}–${MAX_YEAR}).`,
          })
        );
      }
    }
  }

  const companyType = normalized.slice(12, 15);
  if (companyType.length === 3) {
    if (!/^[A-Z]{3}$/.test(companyType)) {
      const badIdx = companyType.search(/[^A-Z]/);
      errors.push(
        makeError({
          field: 'Company Type',
          start: 13 + badIdx,
          end: 13 + badIdx,
          found: companyType[badIdx],
          expected: 'Uppercase letter (A–Z)',
          message: `Position ${13 + badIdx}: Invalid character "${companyType[badIdx]}" in company type ("${companyType}").`,
        })
      );
    } else if (!COMPANY_TYPES[companyType]) {
      errors.push(
        makeError({
          field: 'Company Type',
          start: 13,
          end: 15,
          found: companyType,
          expected: 'Valid MCA company type (e.g. PTC, PLC, OPC, GOI)',
          message: `Positions 13–15: Unrecognized company type "${companyType}".`,
        })
      );
    }
  }

  const regNumber = normalized.slice(15, 21);
  if (regNumber.length === 6 && !/^\d{6}$/.test(regNumber)) {
    const badIdx = regNumber.search(/\D/);
    errors.push(
      makeError({
        field: 'Registration Number',
        start: 16 + badIdx,
        end: 16 + badIdx,
        found: regNumber[badIdx],
        expected: 'Digit (0–9)',
        message: `Position ${16 + badIdx}: Non-digit "${regNumber[badIdx]}" in registration number ("${regNumber}").`,
      })
    );
  }

  const isValid = errors.length === 0;
  const nicDivision = nicCode.slice(0, 2);

  return {
    raw: rawId,
    normalized,
    type: 'CIN',
    isValid,
    errors,
    suggestion: !isValid && !skipSuggest ? suggestFix(rawId) : null,
    decoded: isValid
      ? {
          listingCode: listing,
          listingLabel: LISTING_STATUS[listing],
          nicCode,
          nicSector: NIC_SECTORS[nicDivision] || 'Unknown / Other NIC Sector',
          stateCode,
          stateName: STATE_CODES[stateCode],
          year,
          companyType,
          companyTypeLabel: COMPANY_TYPES[companyType],
          regNumber,
        }
      : null,
  };
}

export function validateLLPIN(rawId, { skipSuggest = false } = {}) {
  const normalized = normalizeId(rawId);
  const errors = [];

  const stripped = normalized.replace(/-/g, '');
  const hyphenCount = (normalized.match(/-/g) || []).length;

  if (hyphenCount > 1) {
    errors.push(
      makeError({
        field: 'Format',
        start: 1,
        end: normalized.length,
        found: `${hyphenCount} hyphens`,
        expected: 'At most 1 hyphen (AAA-1234)',
        message: `Found ${hyphenCount} hyphens. Expected format "AAA-1234".`,
      })
    );
  }

  if (stripped.length !== 7) {
    errors.push(
      makeError({
        field: 'Length',
        start: 1,
        end: Math.max(normalized.length, 1),
        found: `${stripped.length} char(s) (excluding hyphen)`,
        expected: '7 characters (3 letters + 4 digits)',
        message: `Expected 3 letters and 4 digits (e.g. AAA-1234), got ${stripped.length} character(s).`,
      })
    );
  }

  const prefix = stripped.slice(0, 3);
  if (prefix.length === 3 && !/^[A-Z]{3}$/.test(prefix)) {
    const badIdx = prefix.search(/[^A-Z]/);
    errors.push(
      makeError({
        field: 'Alpha Prefix',
        start: badIdx + 1,
        end: badIdx + 1,
        found: prefix[badIdx],
        expected: 'Uppercase letter (A–Z)',
        message: `Position ${badIdx + 1}: Invalid character "${prefix[badIdx]}" in LLPIN prefix ("${prefix}"). Expected A–Z.`,
      })
    );
  }

  const sequence = stripped.slice(3, 7);
  if (sequence.length === 4 && !/^\d{4}$/.test(sequence)) {
    const badIdx = sequence.search(/\D/);
    const posOffset = normalized.includes('-') ? 5 : 4;
    errors.push(
      makeError({
        field: 'Sequence Number',
        start: posOffset + badIdx,
        end: posOffset + badIdx,
        found: sequence[badIdx],
        expected: 'Digit (0–9)',
        message: `Position ${posOffset + badIdx}: Non-digit "${sequence[badIdx]}" in LLPIN number ("${sequence}"). Expected 0–9.`,
      })
    );
  }

  const isValid = errors.length === 0;
  const formatted = `${prefix}-${sequence}`;

  return {
    raw: rawId,
    normalized: isValid ? formatted : normalized,
    type: 'LLPIN',
    isValid,
    errors,
    suggestion: !isValid && !skipSuggest ? suggestFix(rawId) : null,
    decoded: isValid ? { prefix, sequence } : null,
  };
}

export function validateId(rawId) {
  const normalized = normalizeId(rawId);

  if (!normalized) {
    return {
      raw: rawId,
      normalized: '',
      type: 'UNKNOWN',
      isValid: false,
      errors: [
        makeError({
          field: 'Input',
          start: 1,
          end: 1,
          found: '(empty)',
          expected: '21-char CIN or LLPIN (AAA-1234)',
          message: 'Empty value.',
        }),
      ],
      suggestion: null,
      decoded: null,
    };
  }

  if (
    /^[A-Z0-9]{3}-?[A-Z0-9]{4}$/.test(normalized) ||
    (normalized.length <= 10 && !/^[LU]\d/.test(normalized))
  ) {
    return validateLLPIN(rawId);
  }

  return validateCIN(rawId);
}

export function validateBulk(rawText) {
  const entries = parseBulkInput(rawText);
  const results = entries.map((entry) => validateId(entry));

  const summary = results.reduce(
    (acc, item) => {
      acc.total += 1;
      if (item.isValid) acc.valid += 1;
      else acc.invalid += 1;
      if (item.type === 'CIN') acc.cin += 1;
      if (item.type === 'LLPIN') acc.llpin += 1;
      return acc;
    },
    { total: 0, valid: 0, invalid: 0, cin: 0, llpin: 0 }
  );

  return { results, summary };
}
