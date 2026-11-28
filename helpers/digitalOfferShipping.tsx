/**
 * Shipping block for the schema.org Offer on digital items (study notes, test
 * series). Google's merchant listings have no "does not ship" flag, so a
 * download is described as free delivery within India, available at once.
 */
export const DIGITAL_OFFER_SHIPPING_DETAILS = {
  "@type": "OfferShippingDetails",
  shippingRate: { "@type": "MonetaryAmount", value: 0, currency: "INR" },
  shippingDestination: { "@type": "DefinedRegion", addressCountry: "IN" },
  deliveryTime: {
    "@type": "ShippingDeliveryTime",
    handlingTime: { "@type": "QuantitativeValue", minValue: 0, maxValue: 0, unitCode: "DAY" },
    transitTime: { "@type": "QuantitativeValue", minValue: 0, maxValue: 0, unitCode: "DAY" },
  },
} as const;

/**
 * Return policy block for the schema.org Offer on digital items. Mirrors
 * /refund: refunds are limited to the listed cases and must be requested within
 * 30 days, so it is declared as a finite 30 day window pointing at the policy.
 * Google only accepts mail, store or kiosk as the return method; refunds are
 * requested remotely, so it is declared as by mail.
 */
export const DIGITAL_OFFER_RETURN_POLICY = {
  "@type": "MerchantReturnPolicy",
  applicableCountry: "IN",
  returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
  merchantReturnDays: 30,
  merchantReturnLink: "https://testkart.in/refund",
  returnMethod: "https://schema.org/ReturnByMail",
  returnFees: "https://schema.org/FreeReturn",
} as const;
