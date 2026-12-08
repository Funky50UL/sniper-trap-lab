export class ConstantProductAMM {
  constructor({ baseReserve, quoteReserve, feeBps = 30 }) {
    if (!(baseReserve > 0) || !(quoteReserve > 0)) throw new RangeError("Reserves must be positive");
    if (!Number.isInteger(feeBps) || feeBps < 0 || feeBps >= 10_000) throw new RangeError("Invalid feeBps");
    this.baseReserve = baseReserve;
    this.quoteReserve = quoteReserve;
    this.feeBps = feeBps;
  }

  buyBase(quoteIn) {
    if (!(quoteIn > 0) || !Number.isFinite(quoteIn)) throw new RangeError("quoteIn must be positive and finite");
    const feeAdjusted = quoteIn * (1 - this.feeBps / 10_000);
    const baseOut = this.baseReserve * feeAdjusted / (this.quoteReserve + feeAdjusted);
    this.quoteReserve += quoteIn;
    this.baseReserve -= baseOut;
    return { amountOut: baseOut, fee: quoteIn - feeAdjusted, price: quoteIn / baseOut };
  }

  sellBase(baseIn) {
    if (!(baseIn > 0) || !Number.isFinite(baseIn)) throw new RangeError("baseIn must be positive and finite");
    const feeAdjusted = baseIn * (1 - this.feeBps / 10_000);
    const quoteOut = this.quoteReserve * feeAdjusted / (this.baseReserve + feeAdjusted);
    this.baseReserve += baseIn;
    this.quoteReserve -= quoteOut;
    return { amountOut: quoteOut, fee: baseIn - feeAdjusted, price: quoteOut / baseIn };
  }

  get spotPrice() { return this.quoteReserve / this.baseReserve; }
  snapshot() {
    return { baseReserve: this.baseReserve, quoteReserve: this.quoteReserve, feeBps: this.feeBps, spotPrice: this.spotPrice };
  }
}
