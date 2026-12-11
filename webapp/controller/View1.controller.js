sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/Token",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator"
],
function (Controller, Token, Filter, FilterOperator) {
    "use strict";

    return Controller.extend("com.wonderbrands.bomcalculator.controller.View1", {
        onInit: function () {
            // Turn typed / pasted values into tokens, so several materials or plants can be entered.
            ["materialFilter", "plantFilter"].forEach(function (sId) {
                this.byId(sId).addValidator(function (oArgs) {
                    var sText = (oArgs.text || "").trim().toUpperCase();
                    return sText ? new Token({ key: sText, text: sText }) : null;
                });
            }, this);
        },

        /**
         * Typing a value and leaving the field also turns it into a token.
         */
        onFilterInputChange: function (oEvent) {
            var oInput = oEvent.getSource(),
                sValue = (oInput.getValue() || "").trim().toUpperCase();
            if (sValue) {
                oInput.addToken(new Token({ key: sValue, text: sValue }));
                oInput.setValue("");
            }
        },

        onSearch: function () {
            var aFilters = [],
                oMaterialFilter = this._buildFilter("materialFilter", "matnr"),
                oPlantFilter = this._buildFilter("plantFilter", "werks"),
                oBinding = this.byId("bomTable").getBinding("items");

            if (oMaterialFilter) {
                aFilters.push(oMaterialFilter);
            }
            if (oPlantFilter) {
                aFilters.push(oPlantFilter);
            }

            oBinding.filter(aFilters.length ? new Filter({ filters: aFilters, and: true }) : []);
            if (oBinding.isSuspended()) {
                oBinding.resume();
            }
        },

        onClear: function () {
            ["materialFilter", "plantFilter"].forEach(function (sId) {
                var oInput = this.byId(sId);
                oInput.removeAllTokens();
                oInput.setValue("");
            }, this);
        },

        /**
         * Builds an OR filter over the tokens (and any text still typed) of a MultiInput.
         * @param {string} sInputId id of the MultiInput
         * @param {string} sPath property to filter on
         * @returns {sap.ui.model.Filter|null} the filter, or null when the field is empty
         */
        _buildFilter: function (sInputId, sPath) {
            var oInput = this.byId(sInputId),
                aValues = oInput.getTokens().map(function (oToken) {
                    return oToken.getKey();
                }),
                sTyped = (oInput.getValue() || "").trim().toUpperCase();

            if (sTyped && aValues.indexOf(sTyped) === -1) {
                aValues.push(sTyped);
            }
            if (!aValues.length) {
                return null;
            }
            return new Filter({
                filters: aValues.map(function (sValue) {
                    return new Filter(sPath, FilterOperator.EQ, sValue);
                }),
                and: false
            });
        }
    });
});
