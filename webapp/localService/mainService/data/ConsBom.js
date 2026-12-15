/**
 * Mock-mode behaviour for ConsBom (used by `npm run start-mock`; the rows are in ConsBom.json).
 *
 * In the real service, the required quantity (menge) and the key date (datuv) are inputs to the
 * BOM explosion, not values to match rows against. The mock rows were made for one quantity and
 * one date, so these two filters are accepted for every row here. Material, plant and BOM
 * application (capid) still filter the rows as usual.
 */
module.exports = {
    checkFilterValue: function (comparisonType, mockValue, literal, operator, odataRequest) {
        // menge is the only Edm.Decimal and datuv the only Edm.Date property the app filters on
        if (comparisonType === "Edm.Decimal" || comparisonType === "Edm.Date") {
            return true;
        }
        return this.base.checkFilterValue(comparisonType, mockValue, literal, operator, odataRequest);
    }
};
