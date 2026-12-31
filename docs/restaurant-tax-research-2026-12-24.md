# Restaurant tax packs reviewed 24 December 2026

This note covers 21 first releases, all `1.0.0`: 18 new countries plus
Australia, Vietnam and Switzerland. It is implementation guidance, not tax
advice. Merchants remain responsible for registration, exemptions and product
classification.

"Official" below means the law or tax authority page was read directly.
"Secondary" means the rate comes from professional or trade publications.

| Country | Default for restaurant sales | Other categories | Receipts | Minimum FloCafe | Evidence |
| --- | --- | --- | --- | --- | --- |
| Afghanistan | BRT 5% of receipts | BRT 2%, BRT 10% | English, Dari | 3.13.14 | Secondary, sources conflict |
| Albania | TVSH 20% to 31 Dec 2026 | 21% from 1 Jan 2027, 6% agritourism food | Albanian, English | 3.12.22 | Secondary |
| Angola | IVA 14% | 7% qualifying restaurants, 7% simplified regime, 5% basic food, 1% Cabinda | Portuguese, plus both regime titles | 3.12.22 | Official |
| Armenia | VAT 20% | None | English, Armenian | 3.13.14 | Secondary |
| Australia | GST 10% | GST-free food | English | 3.5.6 | Official (September research) |
| Bolivia | IVA 13% of the billed price | None | Spanish | 3.12.22 | Secondary |
| Canada | GST 5% | Every province, see below | English, French | 3.12.22 | Mixed, see below |
| China | VAT 6% | 1% small-scale, 13% resold goods | Chinese | 3.13.14 | Official for 1%, secondary for the rest |
| Costa Rica | IVA 13% | Untaxed 10% service, taxed service | Spanish | 3.12.22 | Official, except the service base |
| El Salvador | IVA 13% | Untaxed tip, taxed service | Spanish | 3.12.22 | Secondary |
| Ethiopia | VAT 15% | None | English, Amharic | 3.13.14 | Secondary (IFS, October 2026) |
| Iran | VAT 10% (year 1405) | None | Persian | 3.13.14 | Secondary |
| Iraq | No tax | 10% deluxe and first class | Arabic | 3.13.14 | Secondary |
| Maldives | GST 8% | TGST 17% | English | 3.5.6 | Secondary |
| Nigeria | VAT 7.5% | Lagos VAT 7.5% + consumption tax 5% | English | 3.12.22 | Lagos official, VAT secondary |
| Rwanda | VAT 18% | None | English, French | 3.12.22 | Secondary |
| Spain | IVA 10% | 21%, 4%, IGIC 7%, IPSI 1/2/4% | Spanish, English | 3.12.22 | IVA official, IGIC and IPSI secondary |
| Sudan | VAT 17% | None | Arabic | 3.14.0 | Secondary for the rate |
| Switzerland | 8.1% | 2.6% takeaway, 3.8% lodging | German, French, Italian | 3.12.22 | Official |
| Tunisia | TVA 7% | 19% alcohol and general rate | French, Arabic | 3.13.14 | Official |
| Vietnam | VAT 8% to 31 Dec 2026 | 10% from 1 Jan 2027, 10% excise goods | Vietnamese, English | 3.12.22 | Secondary, plus September research |

## Rules that apply to every pack

- Each language has a detailed and a simple layout for 32, 36, 40, 42, 44 and
  48 columns. The detailed layout shows the unit price from 40 columns.
- `no_tax` is for a confirmed exemption, an unregistered seller or a
  below-threshold seller. It prints no tax line.
- FloCafe assigns the default category to products that have none. Change
  products with the bulk tax editor, and change packaging, delivery and service
  charge with tax overrides.
- FloCafe does not enforce a pack's end date. A dated rate change needs a new
  pack version or a category change.
- Amounts are rounded to the currency's minor unit. Cash rounding is left out
  because pack rounding would also change card payments.
- Fiscal devices, e-invoicing and government transmission are outside a tax
  pack. The receipt does not replace them.
- Persian, Arabic, Chinese, Armenian and Amharic layouts need a printer profile
  with image printing. The impact printer profile cannot print them. Armenian
  and Amharic also depend on a system font with those scripts.

## Rate changes on 1 January 2027

- **Vietnam**: the temporary 8% rate ends on 31 December 2026 and the 10% rate
  applies again. No extension had been found on 24 December 2026.
  [Rates from 1 January 2027](https://thuvienphapluat.vn/phap-luat/thue-gtgt-nam-2027-la-8-hay-10-con-duoc-giam-2-thue-gtgt-theo-nghi-quyet-204-tu-2027-khong-306072.html)
- **Albania**: Law 126/2026 (Official Gazette No. 274) raises the standard rate
  from 20% to 21%. Certified agritourism food stays at 6%, excluding drinks. The
  increase from 6% to 10% covers other accommodation, which the pack does not
  model. The law text itself could not be read; this rests on
  [Fiscal Solutions](https://www.fiscal-requirements.com/news/6416-albania-introduces-new-vat-rates-and-lowers-the-vat-registration-threshold-from-january-2027)
  and [ALProfit Consult](https://alprofitconsult.al/en/taxes/tvsh/reduced-rates/).
- The new 6% rate for basic foods in Albania is described for goods. No source
  extends it to restaurant meals. A venue that also sells groceries needs advice.
- Version 1.0.1 of both packs applies the new rates to every default category.
  Publish it on 1 January 2027, not earlier: FloCafe applies a version as soon as
  it is activated and does not wait for `effectiveFrom`.
- Publishing does not change shops already using 1.0.0. The owner must install
  the update in the tax settings. New setups get 1.0.1 directly.
- Until 1.0.1 is installed, move products and charges to `standard_2027` on
  1 January 2027. The category stays in 1.0.1 with the same rate as `standard`,
  so products moved to it need no further change.

## Canada

One pack covers the whole country because FloCafe activates one pack per
country without asking for a province. **The default is GST 5%, which is
complete only in Alberta, the Northwest Territories, Nunavut and Yukon, and for
British Columbia meals.** Every other merchant must assign the province's
category to products and charges before selling.

| Province | Category |
| --- | --- |
| Ontario | `on_hst` 13%; `on_small_meal` when qualifying prepared food and drinks total $4.00 or less |
| Nova Scotia | `ns_hst` 14% |
| New Brunswick, Newfoundland and Labrador, Prince Edward Island | `atlantic_hst` 15% |
| Quebec | `qc_gst_qst` 5% + 9.975% |
| British Columbia | `standard` for meals, `bc_liquor` 5% + 10%, `bc_soda` 5% + 7% |
| Saskatchewan | `sk_meal` 5% + 6%, `sk_liquor` 5% + 10% LCT |
| Manitoba | `mb_rst` 5% + 7%; keep `standard` for gratuities and delivery fees shown separately |

- Prices exclude tax by default. A voluntary tip uses `no_tax`.
- Not confirmed from an official text: whether Saskatchewan PST also applies on
  top of the Liquor Consumption Tax, and how PST treats Saskatchewan delivery
  fees and gratuities. The pack charges LCT and GST on alcohol.
- FloCafe has one tax number field. Quebec merchants should put the QST number
  in the footer note. Quebec's certified sales recording system is separate.
- Sources: [CRA rates](https://www.canada.ca/en/revenue-agency/services/tax/businesses/topics/gst-hst-businesses/charge-collect-which-rate.html) · [Manitoba RST 029](https://www.gov.mb.ca/finance/taxation/pubs/bulletins/029.pdf) · [Saskatchewan LCT](https://www.saskatchewan.ca/business/taxes-licensing-and-reporting/provincial-taxes-policies-and-bulletins/liquor-consumption-tax) · [Saskatchewan PST](https://www.saskatchewan.ca/business/taxes-licensing-and-reporting/provincial-taxes-policies-and-bulletins/provincial-sales-tax) · [BC restaurants and liquor sellers](https://www2.gov.bc.ca/gov/content/taxes/sales-taxes/pst/publications/food-beverage-service-providers-retail-liquor-sellers) · [Restaurant guide checked December 2026](https://dinify.ca/guides/restaurant-sales-tax-canada/)

## Countries that need a choice at setup

- **Afghanistan**: VAT is not in force. The business receipts tax is levied on
  the restaurant's gross receipts, so the rules use the inclusive equivalent
  (5% of receipts is 5.263158% of the net amount). Published tiers disagree:
  most give 5% from AFN 750,000 per quarter and 10% for luxury venues, while
  the lower tier appears as 2% or 4%. The current official table could not be
  read. Confirm the rate with the Afghanistan Revenue Department, and use
  `no_tax` if the tax should not appear on bills.
  [E-invoicing and BRT status](https://dddinvoices.com/learn/e-invoicing-afghanistan) · [2024 change report](https://amu.tv/?p=115144)
- **Angola**: the 7% restaurant rate requires property registration, vehicle
  registration, electronic invoicing and up-to-date returns, all together.
  Choose the simplified or exclusion regime receipt when it applies, because
  those invoices must carry the regime's wording.
  [Law 14/23, article 19](https://lex.ao/docs/assembleia-nacional/2023/lei-n-o-14-23-de-28-de-dezembro/)
- **China**: the default is the general taxpayer rate. Small-scale taxpayers
  use `small_scale` until 31 December 2027, and those within the monthly
  CNY 100,000 threshold use `no_tax`. Takeaway cooked or processed by the
  restaurant is catering. Drinks and packaged goods bought and resold without
  processing are taxed as goods. The 13% category fits most of these, but the
  source did not state the drinks rate.
  [Announcement No. 10 of 2026](https://www.mof.gov.cn/jrttts/202602/t20260203_3983175.htm) · [Catering guidance on the Jiangsu tax site](https://jiangsu.chinatax.gov.cn/art/2026/8/14/art_22325_1772373.html)
- **Iraq**: only deluxe and first-class restaurants and hotels owe the 10%
  sales tax, so the default is no tax. Some sources extend it to second-class
  venues. Kurdistan's rules are separate.
  [PwC Iraq](https://taxsummaries.pwc.com/iraq/corporate/other-taxes)
- **Maldives**: use `tourism_sector` for establishments registered in the
  tourism sector. GST applies to the service charge.
  [GST guide](https://pynuxapp.com/guides/maldives-gst/)
- **Nigeria**: in Lagos use `lagos_restaurant` for food and drinks. Keep
  `standard` for the service charge, which is outside the consumption tax base.
  [Lagos tax types](https://lirs.gov.ng/tax-information/tax-types) · [PwC Nigeria](https://taxsummaries.pwc.com/nigeria/corporate/other-taxes)
- **Spain**: takeaway alcohol and sweetened soft drinks use `iva_general`.
  Canary Islands restaurants use `canarias`. Published IPSI rates for Ceuta
  conflict, so confirm the ordinance before choosing an IPSI category. Melilla
  is consistently listed at 1% for bars and one-fork restaurants and 2% for
  other restaurants.
  [VAT Law 37/1992, articles 90 and 91](https://www.boe.es/buscar/act.php?id=BOE-A-1992-28740) · [Invoicing regulation](https://www.boe.es/buscar/act.php?id=BOE-A-2012-14696) · [IPSI rates](https://www.impuestario.com/ipsi)
- **Tunisia**: Table B of the VAT code, January 2026 edition, puts restaurant
  and first-category café services at 7% and excludes the service of alcoholic
  drinks. Several blogs still state 19% for restaurants. Other cafés use
  `general_rate`. The stamp duty on invoices is not modelled.

## Other countries

- **Albania**: agritourism food must come from a certified business, and drinks
  are excluded from its 6% rate. Fiscalised invoices are separate.
  [Rate summary](https://alprofitconsult.al/en/taxes/tvsh/)
- **Armenia**: turnover tax is not charged to customers, so those businesses
  use `no_tax`. The cash register (HDM) receipt is separate.
- **Australia**: use `gst_free_food` only for food sold for consumption off the
  premises that qualifies on the tax office's list.
  [ATO food list](https://www.ato.gov.au/law/view/document?PiT=99991231235958&locid=%27GII%2FGSTIIFL1%2FNAT%2FATO%27)
- **Bolivia**: the tax is 13% of the price including tax, equal to 14.942529%
  of the net price. The receipt therefore prints `IVA 13% @14.942529%`. Law 1733
  changes this method, but no regulation bringing it into force was found.
  [Transparent IVA explanation](https://tugerente.com/blog/iva-transparente-bolivia/)
- **Costa Rica**: Law 9116 requires a 10% service charge for table service,
  shown separately and calculated without tax. No official text settling
  whether IVA applies to it was found. The default leaves it untaxed, and
  `taxable_service` covers the other reading.
  [Law 9635](https://www.oaf.ucr.ac.cr/system/files/Ley%209635.pdf)
- **El Salvador**: tips are outside the IVA base. Use `taxable_service` for a
  service charge that is not a tip. Electronic tax documents are separate.
- **Ethiopia**: turnover tax was abolished in 2025, so unregistered sellers use
  `no_tax`. The registration threshold is ETB 2 million.
  [Survey of the Ethiopian tax system](https://www.taxdev.org/sites/default/files/2026-10/A%20survey%20of%20the%20Ethiopian%20tax%20system_PublicVersion_final.pdf)
- **Iran**: the 10% rate covers year 1405, which ends in March 2027. The 8%
  advance payment asked of some restaurants is not a customer tax. Treatment of
  the service charge was not found; the pack taxes it.
  [Restaurant VAT in 1405](https://noortarazan.com/%D9%85%D8%A7%D9%84%DB%8C%D8%A7%D8%AA-%D8%A8%D8%B1-%D8%A7%D8%B1%D8%B2%D8%B4-%D8%A7%D9%81%D8%B2%D9%88%D8%AF%D9%87-%D8%B1%D8%B3%D8%AA%D9%88%D8%B1%D8%A7%D9%86/)
- **Rwanda**: EBM receipts are separate. The tourism levy covers accommodation.
  [Rwanda Revenue Authority](https://www.rra.gov.rw/)
- **Sudan**: the layout uses the tax invoice title and tax number the authority
  requires for registered sellers. [Tax Chamber](https://tax.gov.sd/)
- **Switzerland**: delivered and takeaway food uses `takeaway_food`. Alcohol
  stays at 8.1%. Voters rejected the VAT increase on 29 November 2026, so these
  rates continue in 2027.
  [Federal Tax Administration](https://www.estv.admin.ch/en/vat-rates-switzerland)
- **Vietnam**: alcohol and other excise goods are excluded from the reduced
  rate. Special consumption tax itself is not modelled.
  [Rate reduction and end date](https://vov.vn/kinh-te/chinh-sach-giam-2-thue-gia-tri-gia-tang-sap-het-han-post1359820.vov)
