/** Test and demo accounts use the .invalid domain: never emailed, left out of stats. */
export function isInternalAddress(email: string) {
  return email.toLowerCase().endsWith(".invalid");
}
