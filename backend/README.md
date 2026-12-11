# Backend changes for the F4 value helps

The Material and Plant filters open an F4 dialog that reads two entity sets,
`MaterialVH` and `PlantVH`, from the same OData V4 service as `ConsBom`
(`ZSD_PP_CONS_BOM`). The service does not offer them yet, so add them in the
ABAP system (Eclipse ADT):

1. Create the two CDS view entities from the files in this folder:
   - `ZI_PP_MATERIAL_VH` (materials with their descriptions, from MARA/MAKT)
   - `ZI_PP_PLANT_VH` (plants, from T001W)

2. Expose them in the service definition `ZSD_PP_CONS_BOM`, under the line that
   exposes `ConsBom`:

   ```abap
   expose ZI_PP_MATERIAL_VH as MaterialVH;
   expose ZI_PP_PLANT_VH    as PlantVH;
   ```

   The names after `as` must be exactly `MaterialVH` and `PlantVH`: the app
   reads `/MaterialVH` and `/PlantVH`.

3. Activate everything. The service binding `ZUI_PP_CONS_BOM_O4` picks the new
   entity sets up on its own; if `$metadata` does not show them, clear the
   metadata cache (`/IWFND/CACHE_CLEANUP` and `/IWBEP/CACHE_CLEANUP`).

Optional: to show the value help in other Fiori apps that use this service,
also annotate the fields of the `ConsBom` custom entity:

```abap
@Consumption.valueHelpDefinition: [{ entity: { name: 'ZI_PP_MATERIAL_VH', element: 'matnr' } }]
matnr : matnr;

@Consumption.valueHelpDefinition: [{ entity: { name: 'ZI_PP_PLANT_VH', element: 'werks' } }]
werks : werks_d;
```

Until the backend is changed, the F4 dialog opens empty (the service answers
404 for the unknown entity sets) and you can still type values by hand.
`npm run start-mock` already serves both entity sets from mock data.
