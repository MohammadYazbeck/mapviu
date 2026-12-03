export const SQUARE_METERS_PER_DONUM = 1000;

export function toDonums(squareMeters: number): number {
  return squareMeters / SQUARE_METERS_PER_DONUM;
}

export function toSquareMeters(donums: number): number {
  return donums * SQUARE_METERS_PER_DONUM;
}

export function areaInputValue(value: number): string {
  return Number(value.toPrecision(12)).toString();
}
