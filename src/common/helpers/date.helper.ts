export function isFutureDate(date: Date): boolean {
  const timestamp = date.getTime();

  return Number.isFinite(timestamp) && timestamp > Date.now();
}

export function isAfterDate(comparand: Date, comparator: Date) {
  const comparandTimestamp = comparand.getTime();
  const comparatorTimestamp = comparator.getTime();

  return (
    Number.isFinite(comparandTimestamp) &&
    Number.isFinite(comparatorTimestamp) &&
    comparandTimestamp > comparatorTimestamp
  );
}
