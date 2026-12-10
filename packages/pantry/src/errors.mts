export class ItemNotFoundError extends Error {
  readonly id: string;

  constructor(id: string, options?: ErrorOptions) {
    super(`No pantry item has the id ${id}`, options);
    this.name = 'ItemNotFoundError';
    this.id = id;
  }
}

export class InvalidItemError extends Error {
  readonly reason: string;

  constructor(reason: string, options?: ErrorOptions) {
    super(`Invalid pantry item: ${reason}`, options);
    this.name = 'InvalidItemError';
    this.reason = reason;
  }
}
