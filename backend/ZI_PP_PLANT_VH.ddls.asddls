@AccessControl.authorizationCheck: #NOT_REQUIRED
@EndUserText.label: 'Plant value help (BOM calculator)'
@Search.searchable: true
@ObjectModel.usageType: { serviceQuality: #A, sizeCategory: #S, dataClass: #CUSTOMIZING }
define view entity ZI_PP_PLANT_VH
  as select from t001w
{
      @Search.defaultSearchElement: true
      @EndUserText.label: 'Plant'
  key werks as werks,

      @Search.defaultSearchElement: true
      @EndUserText.label: 'Plant Name'
      name1 as name1
}
