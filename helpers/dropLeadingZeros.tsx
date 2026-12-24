/*
 * Turns "010" into "10" in the number input itself and returns the result.
 * React leaves "010" on screen when the value is the number 10. Decimals such
 * as "0.5" and "99.50" are kept as typed.
 */
export const dropLeadingZeros = (input: HTMLInputElement): string => {
  const cleaned = input.value.replace(/^0+(?=\d)/, "");
  if (cleaned !== input.value) input.value = cleaned;
  return cleaned;
};