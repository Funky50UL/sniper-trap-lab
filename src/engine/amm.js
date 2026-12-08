export class ConstantProductAMM {
  constructor({ baseReserve, quoteReserve, feeBps = 30, hiddenFeeBps = 0 }) {
    if (!(baseReserve > 0) || !(quoteReserve > 0)) throw new RangeError("Reserves must be positive");
    if (!Number.isInteger(feeBps) || feeBps < 0 || feeBps >= 10_000) throw new RangeError("Invalid feeBps");
    if (!Number.isInteger(hiddenFeeBps) || hiddenFeeBps < 0 || hiddenFeeBps >= 10_000) throw new RangeError("Invalid hiddenFeeBps");
    this.baseReserve = baseReserve;
    this.quoteReserve = quoteReserve;
    this.feeBps = feeBps;
    this.hiddenFeeBps = hiddenFeeBps;
  }

  buyBase(quoteIn) {
    if (!(quoteIn > 0) || !Number.isFinite(quoteIn)) throw new RangeError("quoteIn must be positive and finite");
    const feeAdjusted = quoteIn * (1 - this.feeBps / 10_000);
    const grossBaseOut = this.baseReserve * feeAdjusted / (this.quoteReserve + feeAdjusted);
    const hiddenFee = grossBaseOut * this.hiddenFeeBps / 10_000;
    const amountOut = grossBaseOut - hiddenFee;
    this.quoteReserve += quoteIn;
    this.baseReserve -= grossBaseOut;
    return { amountOut, grossAmountOut: grossBaseOut, fee: quoteIn - feeAdjusted, hiddenFee, price: quoteIn / amountOut };
  }

  sellBase(baseIn) {
    if (!(baseIn > 0) || !Number.isFinite(baseIn)) throw new RangeError("baseIn must be positive and finite");
    const feeAdjusted = baseIn * (1 - this.feeBps / 10_000);
    const grossQuoteOut = this.quoteReserve * feeAdjusted / (this.baseReserve + feeAdjusted);
    const hiddenFee = grossQuoteOut * this.hiddenFeeBps / 10_000;
    const amountOut = grossQuoteOut - hiddenFee;
    this.baseReserve += baseIn;
    this.quoteReserve -= grossQuoteOut;
    return { amountOut, grossAmountOut: grossQuoteOut, fee: baseIn - feeAdjusted, hiddenFee, price: amountOut / baseIn };
  }

  get spotPrice() { return this.quoteReserve / this.baseReserve; }
  snapshot() {
    return { baseReserve: this.baseReserve, quoteReserve: this.quoteReserve, feeBps: this.feeBps, hiddenFeeBps: this.hiddenFeeBps, spotPrice: this.spotPrice };
  }
}
