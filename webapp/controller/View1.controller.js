sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/m/Token",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/ui/comp/valuehelpdialog/ValueHelpDialog",
    "sap/ui/comp/filterbar/FilterBar",
    "sap/m/SearchField",
    "sap/m/Label",
    "sap/m/Text",
    "sap/ui/table/Table",
    "sap/ui/table/Column",
    "sap/m/MessageBox",
    "sap/ui/model/Sorter",
    "sap/ui/model/json/JSONModel"
],
function (Controller, Token, Filter, FilterOperator, ValueHelpDialog, FilterBar, SearchField,
    Label, Text, UITable, UIColumn, MessageBox, Sorter, JSONModel) {
    "use strict";

    /**
     * F4 value help settings per filter field: the standard value help views that the
     * OData service exposes next to ConsBom.
     */
    var VALUE_HELPS = {
        materialFilter: {
            title: "vhMaterialTitle",
            entitySet: "/I_MaterialStdVH",
            key: "Material",
            description: "Material_Text",
            columns: [
                { path: "Material", label: "colMaterial" },
                { path: "Material_Text", label: "colMaterialDescription" }
            ]
        },
        plantFilter: {
            title: "vhPlantTitle",
            entitySet: "/I_PlantStdVH",
            key: "Plant",
            description: "PlantName",
            columns: [
                { path: "Plant", label: "colPlant" },
                { path: "PlantName", label: "vhColPlantName" }
            ]
        }
    };

    return Controller.extend("com.wonderbrands.bomcalculator.controller.View1", {
        onInit: function () {
            this._iSearch = 0;
            this.getView().setModel(new JSONModel({ groups: [], groupCount: 0 }), "results");
            // Turn typed / pasted values into tokens, so several materials or plants can be entered.
            ["materialFilter", "plantFilter"].forEach(function (sId) {
                this.byId(sId).addValidator(function (oArgs) {
                    var sText = (oArgs.text || "").trim().toUpperCase();
                    return sText ? new Token({ key: sText, text: sText }) : null;
                });
            }, this);
        },

        onMaterialValueHelp: function () {
            this._openValueHelp("materialFilter");
        },

        onPlantValueHelp: function () {
            this._openValueHelp("plantFilter");
        },

        /**
         * Opens a multi-select F4 dialog for a filter field. The tokens already in the field are
         * preselected, and the chosen rows replace them when the user presses OK.
         * @param {string} sInputId id of the MultiInput
         */
        _openValueHelp: function (sInputId) {
            var oConfig = VALUE_HELPS[sInputId],
                oInput = this.byId(sInputId),
                oBundle = this.getView().getModel("i18n").getResourceBundle(),
                oView = this.getView(),
                oSearchField,
                oVhTable,
                bErrorShown = false,
                oDialog;

            oDialog = new ValueHelpDialog({
                title: oBundle.getText(oConfig.title),
                key: oConfig.key,
                descriptionKey: oConfig.description,
                supportMultiselect: true,
                supportRanges: false,
                ok: function (oEvent) {
                    oInput.setTokens(oEvent.getParameter("tokens"));
                    oInput.setValue("");
                    oDialog.close();
                },
                cancel: function () {
                    oDialog.close();
                },
                afterClose: function () {
                    oDialog.destroy();
                },
                // The dialog only ticks rows by itself for OData V2 / JSON models, so with OData V4
                // the rows for the chosen values are ticked here.
                updateSelection: function (oEvent) {
                    this._selectValueHelpRows(oVhTable, oConfig.key, oEvent.getParameter("tokenKeys"), true, true);
                }.bind(this),
                tokenRemove: function (oEvent) {
                    this._selectValueHelpRows(oVhTable, oConfig.key, oEvent.getParameter("tokenKeys"), false, false);
                }.bind(this)
            });
            oView.addDependent(oDialog);

            oSearchField = new SearchField({
                placeholder: oBundle.getText("vhSearchPlaceholder"),
                search: function () {
                    this._filterValueHelp(oDialog, oConfig, oSearchField.getValue());
                }.bind(this)
            });
            oDialog.setFilterBar(new FilterBar({
                advancedMode: true,
                basicSearch: oSearchField,
                search: function () {
                    this._filterValueHelp(oDialog, oConfig, oSearchField.getValue());
                }.bind(this)
            }));

            // Our own table (rather than the dialog's built-in one), so the dialog fires
            // updateSelection and tokenRemove, which keep the ticks in step with the chosen values.
            oVhTable = new UITable({
                selectionBehavior: "Row",
                columns: oConfig.columns.map(function (oCol) {
                    return new UIColumn({
                        label: new Label({ text: oBundle.getText(oCol.label) }),
                        template: new Text({ text: "{" + oCol.path + "}", wrapping: false })
                    });
                }),
                rows: {
                    path: oConfig.entitySet,
                    events: {
                        dataReceived: function (oEvent) {
                            var oError = oEvent.getParameter("error");
                            // Say why the list is empty instead of showing blank rows.
                            if (oError && !bErrorShown) {
                                bErrorShown = true;
                                MessageBox.error(oBundle.getText("vhLoadError", [oConfig.entitySet.slice(1),
                                    oError.status ? oError.status + " " + (oError.statusText || "") : oError.message]));
                            }
                        }
                    }
                },
                // after every (re)load, e.g. a search, tick the rows of the chosen values again
                rowsUpdated: function () {
                    oDialog.update();
                }
            });
            oDialog.setTable(oVhTable);

            oDialog.setTokens(oInput.getTokens().map(function (oToken) {
                return new Token({ key: oToken.getKey(), text: oToken.getText() });
            }));
            oDialog.open();
        },

        /**
         * Ticks or unticks the loaded rows of the value help table whose key is in aKeys.
         * Runs synchronously, so the dialog ignores these changes instead of treating them as clicks.
         * @param {sap.ui.table.Table} oTable the dialog's table
         * @param {string} sKeyPath key property of the rows
         * @param {string[]} aKeys keys to change
         * @param {boolean} bSelect true to tick, false to untick
         * @param {boolean} bReset untick every row first
         */
        _selectValueHelpRows: function (oTable, sKeyPath, aKeys, bSelect, bReset) {
            var oBinding, i, oContext;

            if (!oTable) {
                return;
            }

            oBinding = oTable.getBinding("rows");
            if (bReset) {
                oTable.clearSelection();
            }
            for (i = 0; oBinding && i < oBinding.getLength(); i++) {
                oContext = oTable.getContextByIndex(i);
                if (oContext && aKeys.indexOf(oContext.getProperty(sKeyPath)) !== -1) {
                    if (bSelect) {
                        oTable.addSelectionInterval(i, i);
                    } else {
                        oTable.removeSelectionInterval(i, i);
                    }
                }
            }
        },

        /**
         * Searches the value help list with the service's own search ($search), which looks
         * in the ID and the description.
         */
        _filterValueHelp: function (oDialog, oConfig, sQuery) {
            oDialog.getTableAsync().then(function (oTable) {
                var sValue = (sQuery || "").trim();
                oTable.getBinding("rows").changeParameters({ $search: sValue || undefined });
            });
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
            var aMaterials = this._getFilterValues("materialFilter"),
                aPlants = this._getFilterValues("plantFilter"),
                aFilters = [],
                oMaterialFilter = this._buildFilter("materialFilter", "matnr"),
                oPlantFilter = this._buildFilter("plantFilter", "werks"),
                oTable = this.byId("bomTable"),
                oResults = this.getView().getModel("results"),
                oBundle = this.getView().getModel("i18n").getResourceBundle(),
                iSearch = ++this._iSearch,
                that = this;

            if (oMaterialFilter) {
                aFilters.push(oMaterialFilter);
            }
            if (oPlantFilter) {
                aFilters.push(oPlantFilter);
            }

            // Load the whole result once, so it can be grouped into BOM header rows that
            // expand to their components.
            oTable.setBusy(true);
            this.getView().getModel()
                .bindList("/ConsBom", undefined, [new Sorter("matnr"), new Sorter("werks"), new Sorter("verid"),
                    new Sorter("idnrk")], aFilters)
                .requestContexts(0, Infinity)
                .then(function (aContexts) {
                    var aRows = aContexts.map(function (oContext) {
                        return oContext.getObject();
                    });

                    if (iSearch !== that._iSearch) {
                        return; // a newer search has started
                    }
                    oResults.setData(that._groupRows(aRows));
                    oTable.collapseAll();
                    that._checkCombinations(aMaterials, aPlants, aRows);
                })
                .catch(function (oError) {
                    if (iSearch !== that._iSearch) {
                        return;
                    }
                    oResults.setData({ groups: [], groupCount: 0 });
                    MessageBox.error(oBundle.getText("searchError", [oError.message]));
                })
                .finally(function () {
                    if (iSearch === that._iSearch) {
                        oTable.setBusy(false);
                    }
                });
        },

        onExpandAll: function () {
            this.byId("bomTable").expandToLevel(1);
        },

        onCollapseAll: function () {
            this.byId("bomTable").collapseAll();
        },

        /**
         * Groups the result rows into one header row per BOM (material, plant, production
         * version, BOM, alternative) with the components as its children.
         * @param {object[]} aRows ConsBom rows
         * @returns {object} data for the results model
         */
        _groupRows: function (aRows) {
            var mGroups = {},
                aGroups = [],
                mState = { 1: "Error", 2: "Warning", 3: "Success" };

            aRows.forEach(function (oRow) {
                var sKey = [oRow.matnr, oRow.werks, oRow.verid, oRow.stlnr, oRow.stlal].join("|"),
                    oGroup = mGroups[sKey];

                if (!oGroup) {
                    oGroup = mGroups[sKey] = {
                        isGroup: true,
                        id: oRow.matnr,
                        description: oRow.maktx,
                        werks: oRow.werks,
                        verid: oRow.verid,
                        bom: oRow.stlnr + " / " + oRow.stlal,
                        menge: oRow.menge,
                        children: []
                    };
                    aGroups.push(oGroup);
                }
                oGroup.children.push({
                    isGroup: false,
                    id: oRow.idnrk,
                    description: oRow.comp_maktx,
                    zgross_req: oRow.zgross_req,
                    meins: oRow.meins,
                    msg: oRow.msg,
                    msgState: mState[oRow.msg_crit] || "None"
                });
            });

            // show a component's message on its BOM header too, so it is seen while collapsed
            aGroups.forEach(function (oGroup) {
                var oWorst = oGroup.children.filter(function (oChild) {
                    return oChild.msg;
                }).sort(function (a, b) {
                    return ["Error", "Warning", "Success", "None"].indexOf(a.msgState)
                        - ["Error", "Warning", "Success", "None"].indexOf(b.msgState);
                })[0];
                if (oWorst) {
                    oGroup.msg = oWorst.msg;
                    oGroup.msgState = oWorst.msgState;
                }
            });

            return { groups: aGroups, groupCount: aGroups.length };
        },

        /**
         * Warns about chosen material / plant combinations for which the search returned no
         * BOM data.
         * @param {string[]} aMaterials chosen materials
         * @param {string[]} aPlants chosen plants
         * @param {object[]} aRows the rows the search returned
         */
        _checkCombinations: function (aMaterials, aPlants, aRows) {
            var oBundle = this.getView().getModel("i18n").getResourceBundle(),
                aFound = aRows.map(function (oRow) {
                    return oRow.matnr + "|" + oRow.werks;
                }),
                aMissing = [];

            if (!aMaterials.length || !aPlants.length) {
                return;
            }
            aMaterials.forEach(function (sMaterial) {
                aPlants.forEach(function (sPlant) {
                    if (aFound.indexOf(sMaterial + "|" + sPlant) === -1) {
                        aMissing.push(oBundle.getText("combinationLine", [sMaterial, sPlant]));
                    }
                });
            });
            if (aMissing.length) {
                MessageBox.warning(oBundle.getText(
                    aMissing.length === aMaterials.length * aPlants.length
                        ? "combinationNoneFound" : "combinationSomeMissing") + "\n\n" + aMissing.join("\n"), {
                    title: oBundle.getText("combinationTitle")
                });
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
         * Returns the values of a filter field: its tokens plus any text still typed in it.
         * @param {string} sInputId id of the MultiInput
         * @returns {string[]} the values, upper case
         */
        _getFilterValues: function (sInputId) {
            var oInput = this.byId(sInputId),
                aValues = oInput.getTokens().map(function (oToken) {
                    return oToken.getKey();
                }),
                sTyped = (oInput.getValue() || "").trim().toUpperCase();

            if (sTyped && aValues.indexOf(sTyped) === -1) {
                aValues.push(sTyped);
            }
            return aValues;
        },

        /**
         * Builds an OR filter over the tokens (and any text still typed) of a MultiInput.
         * @param {string} sInputId id of the MultiInput
         * @param {string} sPath property to filter on
         * @returns {sap.ui.model.Filter|null} the filter, or null when the field is empty
         */
        _buildFilter: function (sInputId, sPath) {
            var aValues = this._getFilterValues(sInputId);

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
