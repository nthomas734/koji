import type { DeskCard, DeskRow } from './stopPrep';
import type { Booking } from './bookings';

// Rows live in the private desk card's JSON. One train booking can cover several legs.
type RailRow = DeskRow & { leg: string; booking_id: number; travel_date: string };
export function isRailRow(r: DeskRow): r is RailRow {
  return !!r && typeof r.leg === 'string' && !!r.leg && typeof r.booking_id === 'number' && !!r.travel_date;
}
export function isStationCard(card: DeskCard) {
  return Array.isArray(card.rows) && card.rows.some(isRailRow);
}

type RailBooking = Pick<Booking, 'kind' | 'status' | 'for_date'>;
export function availableCards(cards: DeskCard[], bookings: Map<number, RailBooking>, today: string): DeskCard[] {
  return cards.flatMap(card => {
    if (!isStationCard(card)) return [card];
    const rows = card.rows.filter(isRailRow).filter(row => {
      const b = bookings.get(row.booking_id);
      return b?.kind === 'train' && b.status !== 'booked' && b.status !== 'skipped'
        && b.for_date === row.travel_date && row.travel_date >= today;
    });
    return rows.length ? [{ ...card, rows }] : [];
  });
}
