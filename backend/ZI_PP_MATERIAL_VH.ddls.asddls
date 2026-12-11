@AccessControl.authorizationCheck: #NOT_REQUIRED
@EndUserText.label: 'Material value help (BOM calculator)'
@Search.searchable: true
@ObjectModel.usageType: { serviceQuality: #A, sizeCategory: #L, dataClass: #MASTER }
define view entity ZI_PP_MATERIAL_VH
  as select from mara
    left outer join makt on  makt.matnr = mara.matnr
                         and makt.spras = $session.system_language
{
      @Search.defaultSearchElement: true
      @Search.fuzzinessThreshold: 0.8
      @EndUserText.label: 'Material'
  key mara.matnr as matnr,

      @Search.defaultSearchElement: true
      @Search.fuzzinessThreshold: 0.8
      @EndUserText.label: 'Material Description'
      makt.maktx as maktx,

      @EndUserText.label: 'Material Type'
      mara.mtart as mtart
}
