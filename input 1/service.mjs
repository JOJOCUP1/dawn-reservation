import { randomUUID } from 'node:crypto';

export function createInventory({ stock = { WIDGET: 5, CABLE: 5 }, beforeCommit = async () => {} } = {}) {
  const available = new Map(Object.entries(stock));
  const reservations = new Map();
  const keys = new Map();

  async function reserve({ key, sku, quantity }) {
    if (typeof key !== 'string' || !key.trim() || !available.has(sku) || !Number.isInteger(quantity) || quantity < 1) {
      return { status: 400, error: 'invalid_request' };
    }
    const signature = JSON.stringify([sku, quantity]);
    const previous = keys.get(key);
    if (previous) {
      if (previous.signature !== signature) return { status: 409, error: 'key_conflict' };
      return { status: 200, replayed: true, reservation: reservations.get(previous.id) };
    }
    if (available.get(sku) < quantity) return { status: 409, error: 'insufficient_stock' };

    // The adapter represents asynchronous work needed before the inventory commit.
    await beforeCommit({ key, sku, quantity });
    const reservation = { id: randomUUID(), sku, quantity };
    available.set(sku, available.get(sku) - quantity);
    reservations.set(reservation.id, reservation);
    keys.set(key, { signature, id: reservation.id });
    return { status: 201, replayed: false, reservation };
  }

  return {
    reserve,
    snapshot: () => ({ stock: Object.fromEntries(available), reservations: [...reservations.values()] }),
  };
}
