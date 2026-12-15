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
        },
        versionFilter: {
            title: "vhVersionTitle",
            entitySet: "/ProdVersionVH",
            key: "ProductionVersion",
            description: "ProductionVersionText",
            columns: [
                { path: "ProductionVersion", label: "filterVersion" },
                { path: "ProductionVersionText", label: "colDescription" }
            ]
        },
        // one value only (the service takes a single BOM application), and the list cannot
        // use $search, so the search box filters on code and description instead
        bomAppFilter: {
            title: "vhBomAppTitle",
            entitySet: "/BomApplicationVH",
            key: "BomApplication",
            description: "BomApplicationName",
            singleValue: true,
            searchable: false,
            columns: [
                { path: "BomApplication", label: "filterBomApp" },
                { path: "BomApplicationName", label: "colDescription" }
            ]
        }
    };

    return Controller.extend("com.wonderbrands.bomcalculator.controller.View1", {
        onInit: function () {
            this._iSearch = 0;
            this.getView().setModel(new JSONModel({ groups: [], groupCount: 0 }), "results");
            // Turn typed / pasted values into tokens, so several materials, plants or versions can be entered.
            ["materialFilter", "plantFilter", "versionFilter"].forEach(function (sId) {
                this.byId(sId).addValidator(function (oArgs) {
                    var sText = (oArgs.text || "").trim().toUpperCase();
                    return sText ? new Token({ key: sText, text: sText }) : null;
                });
            }, this);
            this._resetSettingsFilters();
        },

        onMaterialValueHelp: function () {
            this._openValueHelp("materialFilter");
        },

        onPlantValueHelp: function () {
            this._openValueHelp("plantFilter");
        },

        onVersionValueHelp: function () {
            this._openValueHelp("versionFilter");
        },

        onBomAppValueHelp: function () {
            this._openValueHelp("bomAppFilter");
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
                supportMultiselect: !oConfig.singleValue,
                supportRanges: false,
                ok: function (oEvent) {
                    var aTokens = oEvent.getParameter("tokens") || [];
                    if (oConfig.singleValue) {
                        // plain input: take the chosen value (or keep the old one if none was chosen)
                        if (aTokens.length) {
                            oInput.setValue(aTokens[0].getKey());
                        }
                    } else {
                        oInput.setTokens(aTokens);
                        oInput.setValue("");
                    }
                    oInput.setValueState("None");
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

            // preselect what is already in the field
            if (oConfig.singleValue) {
                oDialog.setTokens(oInput.getValue() ? [new Token({ key: oInput.getValue(), text: oInput.getValue() })] : []);
            } else {
                oDialog.setTokens(oInput.getTokens().map(function (oToken) {
                    return new Token({ key: oToken.getKey(), text: oToken.getText() });
                }));
            }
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
         * Searches the value help list. Lists that support it use the service's own search
         * ($search), which looks in the ID and the description. Lists that do not (searchable:
         * false) get a "contains" filter on the ID and the description instead.
         */
        _filterValueHelp: function (oDialog, oConfig, sQuery) {
            oDialog.getTableAsync().then(function (oTable) {
                var sValue = (sQuery || "").trim(),
                    oBinding = oTable.getBinding("rows"),
                    aTexts;

                if (oConfig.searchable !== false) {
                    oBinding.changeParameters({ $search: sValue || undefined });
                    return;
                }
                if (!sValue) {
                    oBinding.filter([]);
                    return;
                }
                // The service filter is case-sensitive (it offers no tolower), so the description
                // is searched as typed and with a capital first letter, e.g. "cost" finds "Costing".
                aTexts = [sValue, sValue.charAt(0).toUpperCase() + sValue.slice(1)].filter(function (sText, i, a) {
                    return a.indexOf(sText) === i;
                });
                oBinding.filter(new Filter({
                    filters: [new Filter(oConfig.key, FilterOperator.Contains, sValue.toUpperCase())]
                        .concat(aTexts.map(function (sText) {
                            return new Filter(oConfig.description, FilterOperator.Contains, sText);
                        })),
                    and: false
                }));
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
                oInput.setValueState("None");
            }
        },

        /**
         * Quantity / BOM application changed: write the BOM application in upper case and
         * remove an error shown on the field.
         */
        onRequiredFieldChange: function (oEvent) {
            var oInput = oEvent.getSource();
            if (oInput === this.byId("bomAppFilter")) {
                oInput.setValue((oInput.getValue() || "").trim().toUpperCase());
            }
            oInput.setValueState("None");
        },

        onSearch: function () {
            var oSettings = this._validateFilters(),
                aMaterials = this._getFilterValues("materialFilter"),
                aPlants = this._getFilterValues("plantFilter"),
                aFilters,
                oTable = this.byId("bomTable"),
                oResults = this.getView().getModel("results"),
                oBundle = this.getView().getModel("i18n").getResourceBundle(),
                iSearch,
                that = this;

            if (!oSettings) {
                return; // a required field is empty or wrong; _validateFilters told the user
            }
            iSearch = ++this._iSearch;

            // The service requires material, plant, quantity and BOM application;
            // the key date is optional (the service uses today without it).
            aFilters = [
                this._buildFilter("materialFilter", "matnr"),
                this._buildFilter("plantFilter", "werks"),
                new Filter("menge", FilterOperator.EQ, oSettings.quantity),
                new Filter("capid", FilterOperator.EQ, oSettings.bomApp)
            ];
            if (oSettings.keyDate) {
                aFilters.push(new Filter("datuv", FilterOperator.EQ, oSettings.keyDate));
            }
            // production version is optional: only filter on it when one or more are entered
            if (this._getFilterValues("versionFilter").length) {
                aFilters.push(this._buildFilter("versionFilter", "verid"));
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
            ["materialFilter", "plantFilter", "versionFilter"].forEach(function (sId) {
                var oInput = this.byId(sId);
                oInput.removeAllTokens();
                oInput.setValue("");
                oInput.setValueState("None");
            }, this);
            this._resetSettingsFilters();
        },

        /**
         * Puts the default values into the quantity, BOM application and key date fields.
         */
        _resetSettingsFilters: function () {
            var oToday = new Date(),
                sToday = [oToday.getFullYear(), ("0" + (oToday.getMonth() + 1)).slice(-2),
                    ("0" + oToday.getDate()).slice(-2)].join("-");

            this.byId("quantityFilter").setValue("1").setValueState("None");
            this.byId("bomAppFilter").setValue("PP01").setValueState("None");
            this.byId("keyDateFilter").setValue(sToday).setValueState("None");
        },

        /**
         * Checks the required filter fields. Marks each wrong field in red and shows one message
         * that lists them.
         * @returns {{quantity: string, bomApp: string, keyDate: string}|null} the checked quantity,
         *     BOM application and key date (yyyy-MM-dd, may be empty), or null when a field is wrong
         */
        _validateFilters: function () {
            var oBundle = this.getView().getModel("i18n").getResourceBundle(),
                oQuantityInput = this.byId("quantityFilter"),
                oBomAppInput = this.byId("bomAppFilter"),
                oKeyDatePicker = this.byId("keyDateFilter"),
                sQuantity = (oQuantityInput.getValue() || "").trim(),
                fQuantity = Number(sQuantity),
                sBomApp = (oBomAppInput.getValue() || "").trim().toUpperCase(),
                aProblems = [];

            function check(oControl, bOk, sTextKey) {
                oControl.setValueState(bOk ? "None" : "Error");
                if (!bOk) {
                    oControl.setValueStateText(oBundle.getText(sTextKey));
                    aProblems.push(oBundle.getText(sTextKey));
                }
            }

            check(this.byId("materialFilter"), this._getFilterValues("materialFilter").length > 0, "errMaterialRequired");
            check(this.byId("plantFilter"), this._getFilterValues("plantFilter").length > 0, "errPlantRequired");
            // the service keeps 3 decimals, so the value must still be above 0 after rounding to them
            check(oQuantityInput, sQuantity !== "" && isFinite(fQuantity) && Math.round(fQuantity * 1000) > 0,
                "errQuantityRequired");
            check(oBomAppInput, sBomApp !== "", "errBomAppRequired");
            check(oKeyDatePicker, oKeyDatePicker.isValidValue(), "errKeyDateInvalid");

            if (aProblems.length) {
                MessageBox.error(aProblems.join("\n"), { title: oBundle.getText("errFiltersTitle") });
                return null;
            }
            return {
                // up to 3 decimals, with a decimal point and no thousands separator
                quantity: String(Math.round(fQuantity * 1000) / 1000),
                bomApp: sBomApp,
                keyDate: oKeyDatePicker.getValue()
            };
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
