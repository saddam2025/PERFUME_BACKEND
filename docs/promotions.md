# Promotions behavior

The promotion schema is additive and all new order snapshot fields have defaults. Existing Product documents continue to use `stockBySize` (or aggregate `stock`), and existing orders without `appliedPromotions` are read as orders with no promotions. No data migration is required for the feature to remain off until an offer is created.

For each product in a cart, all eligible stackable offers apply. Of the eligible non-stackable offers, only the offer with the largest monetary benefit applies; priority and promotion ID break ties. Buy-X-get-Y tiers repeatedly use the qualifying tier with the greatest minimum quantity, then reevaluate the unconsumed purchased units. Example: tiers 3+1 and 6+4 produce 4 free units from 7 purchased units, and 5 free units from 9. Free quantities are added to the order at zero payable value and must pass variant stock checks.

Affiliate commission remains the configured per-piece amount, prorated by the paid product amount after percentage, bundle, and affiliate-code discounts. Complimentary units receive no commission. Orders save their promotion rules, free variant selections, discount, affiliate discount, and shipping charge so updates/deletion do not change the historical order. Paymob callbacks recompute against those snapshots and compare the signed amount with the saved final total; callbacks do not query current promotions.

Shipping is calculated once for each distinct product in the order using its configured `shippingCost`, regardless of quantity or volume. Existing products default to EGP 0 until an administrator sets their shipping cost; there is no order-value free-shipping threshold.
