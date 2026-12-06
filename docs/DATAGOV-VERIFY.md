# data.gov.in Mandi API Verification Report (Phase A)

## 1. Environment Check
- API Key (DATA_GOV_IN_API_KEY): **set (length 56)**
- `DATA_GOV_RESOURCE_ID`: **set (length 36)**
- Resource ID: `<DATA_GOV_RESOURCE_ID>`

## 2. Basic Call (No Filter, `limit=5`)
- Masked URL: `https://api.data.gov.in/resource/<DATA_GOV_RESOURCE_ID>?api-key=***&format=json&limit=5`
- HTTP Status: `200`
- Valid JSON: `true`
- `records` array present: `true` (count: `5`)

## 3. Top-Level Response Fields
- `created`: `1627939168`
- `updated`: `1796580051`
- `created_date`: `"2021-08-02T21:19:28Z"`
- `updated_date`: `"2026-12-06T18:00:51Z"`
- `active`: `"1"`
- `index_name`: `"<DATA_GOV_RESOURCE_ID>"`
- `org`: `["Ministry of Agriculture and Farmers Welfare","Department of Agriculture and Farmers Welfare"]`
- `org_type`: `"Central"`
- `source`: `"data.gov.in"`
- `title`: `"Current Daily Price of Various Commodities from Various Markets (Mandi)"`
- `external_ws_url`: `""`
- `visualizable`: `"1"`
- `field` (Array[10])
- `external_ws`: `0`
- `catalog_uuid`: `"6141ea17-a69d-4713-b600-0a43c8fd9a6c"`
- `sector`: `["Agriculture","Agricultural Marketing"]`
- `target_bucket`: `{"field":"<DATA_GOV_RESOURCE_ID>","index":"daily_mandi_price","type":"6141ea17-a69d-4713-b600-0a43c8fd9a6c`
- `desc`: `"Current Daily Price of Various Commodities from Various Markets (Mandi)"`
- `field_exposed`: `[{"name":"State","id":"state.keyword","type":"keyword"},{"name":"District","id":"district","type":"keyword"},{"name":"Ma`
- `message`: `"Resource lists"`
- `version`: `"2.2.0"`
- `status`: `"ok"`
- `total`: `9245`
- `count`: `5`
- `limit`: `"5"`
- `offset`: `"0"`
- `records` (Array[5])

## 4. Exact Record Fields & Sample Record
- Field names: `state`, `district`, `market`, `commodity`, `variety`, `grade`, `arrival_date`, `min_price`, `max_price`, `modal_price`
```json
{
  "state": "Andhra Pradesh",
  "district": "Prakasam",
  "market": "Santhamaguluru APMC",
  "commodity": "Maize",
  "variety": "Hybrid",
  "grade": "FAQ",
  "arrival_date": "06/12/2026",
  "min_price": 2500,
  "max_price": 2580,
  "modal_price": 2550
}
```

## 5. `arrival_date` Format
- Date field: `arrival_date`
- Detected format: `dd/mm/yyyy (example: 06/12/2026)`

## 6. Price Fields & Unit Metadata
- Price-related keys: `min_price`, `max_price`, `modal_price`
- Field metadata: [{"name":"Min_x0020_Price","id":"min_price","type":"double"},{"name":"Max_x0020_Price","id":"max_price","type":"double"},{"name":"Modal_x0020_Price","id":"modal_price","type":"double"}]

## 7. Filter Syntax Matrix (`Madhya Pradesh` + `Wheat`)
- `filters[state] & filters[commodity]`: HTTP `200`, records=`5` -> **WORKS**
- `filters[state.keyword] & filters[commodity.keyword]`: HTTP `200`, records=`5` -> **WORKS**
- `filters[State] & filters[Commodity]`: HTTP `200`, records=`0` -> **FAILED / EMPTY**
- `filters[State.keyword] & filters[Commodity.keyword]`: HTTP `200`, records=`0` -> **FAILED / EMPTY**
- `filters[state_name] & filters[commodity_name]`: HTTP `200`, records=`0` -> **FAILED / EMPTY**

## 8. Pagination & Max Limit
- `offset` works (`offset=0` != `offset=5`): `true`
- `limit=100`: HTTP `200`, returned `100`
- `limit=500`: HTTP `200`, returned `500`
- `limit=1000`: HTTP `0`, returned `0`

## 9. Latest `arrival_date` & Total Row Count
- API `total`: `9245`
- Sample `arrival_date` values in batch: 06/12/2026

## 10. Commodity Spelling Map
- Wheat (`wheat`): **Wheat**
- Paddy (Dhan) (`paddy`): **Paddy(Common)**
- Rice (`rice`): **Rice**
- Maize (`maize`): **Maize**
- Bajra (Pearl Millet) (`bajra`): **Bajra(Pearl Millet/Cumbu)**
