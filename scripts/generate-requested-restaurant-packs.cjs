#!/usr/bin/env node

'use strict';

// Builds the December 2026 restaurant packs: 18 new countries plus the first
// releases of Australia, Vietnam and Switzerland, and their later versions.
// Existing artifacts are never overwritten, because a tagged one is immutable. Sources and limits:
// docs/restaurant-tax-research-2026-12-24.md

const fs = require('node:fs');
const path = require('node:path');
const { compareSemver } = require('./tax-packs/prepare-release.cjs');

const PUBLISHED_AT = '2026-12-24';
const PAPER_COLUMNS = [32, 36, 40, 42, 44, 48];
const LATIN = '3.5.6';
const RASTER = '3.12.22'; // First version that prints accented text as an image on ASCII-only printers.
const NON_LATIN = '3.13.14';

// Printed receipt text. qty <= 3, rate <= 7, amt <= 9 and total <= 10 characters.
const languages = {
  en: { item: 'ITEM', qty: 'QTY', rate: 'RATE', amt: 'AMT', sum: 'TOTAL', subtotal: 'Subtotal', discount: 'Discount', total: 'Total', service: 'Service charge', delivery: 'Delivery', packaging: 'Packaging', thanks: 'Thank you for your visit', detailed: 'Detailed', simple: 'Simple' },
  es: { item: 'ARTÍCULO', qty: 'CNT', rate: 'PRECIO', amt: 'IMPORTE', sum: 'IMPORTE', subtotal: 'Subtotal', discount: 'Descuento', total: 'Total a pagar', service: 'Servicio', delivery: 'Envío', packaging: 'Envase', thanks: 'Gracias por su visita', detailed: 'Detallado', simple: 'Simple' },
  pt: { item: 'ARTIGO', qty: 'QTD', rate: 'PREÇO', amt: 'VALOR', sum: 'VALOR', subtotal: 'Subtotal', discount: 'Desconto', total: 'Total a pagar', service: 'Serviço', delivery: 'Entrega', packaging: 'Embalagem', thanks: 'Obrigado pela sua visita', detailed: 'Detalhado', simple: 'Simples' },
  fr: { item: 'ARTICLE', qty: 'QTÉ', rate: 'P.U.', amt: 'MONTANT', sum: 'MONTANT', subtotal: 'Sous-total', discount: 'Remise', total: 'Total à payer', service: 'Service', delivery: 'Livraison', packaging: 'Emballage', thanks: 'Merci de votre visite', detailed: 'Détaillé', simple: 'Simple' },
  de: { item: 'ARTIKEL', qty: 'ANZ', rate: 'PREIS', amt: 'BETRAG', sum: 'BETRAG', subtotal: 'Zwischensumme', discount: 'Rabatt', total: 'Total', service: 'Bedienung', delivery: 'Lieferung', packaging: 'Verpackung', thanks: 'Danke für Ihren Besuch', detailed: 'Detailliert', simple: 'Einfach' },
  it: { item: 'ARTICOLO', qty: 'QTÀ', rate: 'PREZZO', amt: 'IMPORTO', sum: 'IMPORTO', subtotal: 'Subtotale', discount: 'Sconto', total: 'Totale', service: 'Servizio', delivery: 'Consegna', packaging: 'Imballaggio', thanks: 'Grazie per la visita', detailed: 'Dettagliata', simple: 'Semplice' },
  sq: { item: 'ARTIKULLI', qty: 'SAS', rate: 'ÇMIMI', amt: 'VLERA', sum: 'VLERA', subtotal: 'Nëntotali', discount: 'Zbritje', total: 'Totali', service: 'Shërbimi', delivery: 'Dërgesa', packaging: 'Paketimi', thanks: 'Faleminderit për vizitën', detailed: 'E detajuar', simple: 'E thjeshtë' },
  vi: { item: 'MÓN', qty: 'SL', rate: 'Đ.GIÁ', amt: 'T.TIỀN', sum: 'T.TIỀN', subtotal: 'Tạm tính', discount: 'Giảm giá', total: 'Tổng cộng', service: 'Phí phục vụ', delivery: 'Phí giao hàng', packaging: 'Phí đóng gói', thanks: 'Cảm ơn quý khách', detailed: 'Chi tiết', simple: 'Đơn giản' },
  ar: { item: 'الصنف', qty: 'عدد', rate: 'السعر', amt: 'المبلغ', sum: 'المبلغ', subtotal: 'المجموع الفرعي', discount: 'الخصم', total: 'الإجمالي', service: 'رسوم الخدمة', delivery: 'التوصيل', packaging: 'التغليف', thanks: 'شكرا لزيارتكم', detailed: 'مفصلة', simple: 'مبسطة' },
  fa: { item: 'شرح', qty: 'عدد', rate: 'فی', amt: 'مبلغ', sum: 'مبلغ', subtotal: 'جمع جزء', discount: 'تخفیف', total: 'جمع کل', service: 'حق سرویس', delivery: 'ارسال', packaging: 'بسته‌بندی', thanks: 'از بازدید شما سپاسگزاریم', detailed: 'کامل', simple: 'ساده' },
  zh: { item: '品名', qty: '数', rate: '单价', amt: '金额', sum: '金额', subtotal: '小计', discount: '优惠', total: '合计', service: '服务费', delivery: '配送费', packaging: '包装费', thanks: '谢谢惠顾', detailed: '明细', simple: '简洁' },
  hy: { item: 'ԱՊՐԱՆՔ', qty: 'ՔՆԿ', rate: 'ԳԻՆ', amt: 'ԳՈՒՄԱՐ', sum: 'ԳՈՒՄԱՐ', subtotal: 'Միջանկյալ', discount: 'Զեղչ', total: 'Ընդամենը', service: 'Սպասարկում', delivery: 'Առաքում', packaging: 'Փաթեթավորում', thanks: 'Շնորհակալություն', detailed: 'Մանրամասն', simple: 'Պարզ' },
  am: { item: 'ዝርዝር', qty: 'ብዛት', rate: 'ዋጋ', amt: 'መጠን', sum: 'መጠን', subtotal: 'ንዑስ ድምር', discount: 'ቅናሽ', total: 'ጠቅላላ ድምር', service: 'የአገልግሎት ክፍያ', delivery: 'ማድረሻ', packaging: 'ማሸጊያ', thanks: 'እናመሰግናለን', detailed: 'ዝርዝር', simple: 'ቀላል' },
};

// r: [ruleId, printed label, rate]. c: [categoryId, label, [ruleIds]].
// `charges` overrides the rules of the packaging/delivery/service_charge defaults.
const countries = {
  AF: {
    name: 'Afghanistan', currency: 'AFN', decimals: 0, minFlo: NON_LATIN, registration: 'TIN',
    standard: 'Restaurant with AFN 750,000 or more per quarter (BRT 5% of receipts)',
    r: [['standard', 'BRT 5%', '5.263158'], ['brt-small', 'BRT 2%', '2.040816'], ['brt-luxury', 'BRT 10%', '11.111111']],
    c: [['brt_small', 'Restaurant below AFN 750,000 per quarter (BRT 2% of receipts)', ['brt-small']], ['brt_luxury', 'Luxury restaurant or hotel (BRT 10% of receipts)', ['brt-luxury']]],
    none: 'No BRT line on the bill (confirmed status)',
    t: [{ lang: 'en', title: 'RESTAURANT RECEIPT', tax: 'BRT', reg: 'TIN' }, { lang: 'fa', title: 'رسید رستورانت', tax: 'BRT', reg: 'نمبر تشخیصیه' }],
  },
  AL: {
    name: 'Albania', currency: 'ALL', decimals: 0, minFlo: RASTER, registration: 'NIPT', effectiveTo: '2026-12-31',
    pattern: '^[A-Z]\\d{8}[A-Z]$', standard: 'Restaurant supply until 31 December 2026 (TVSH 20%)',
    r: [['standard', 'TVSH', '20'], ['tvsh-2027', 'TVSH', '21'], ['tvsh-agritourism', 'TVSH', '6']],
    c: [['standard_2027', 'Restaurant supply from 1 January 2027 (TVSH 21%)', ['tvsh-2027']], ['agritourism_food', 'Certified agritourism food, excluding drinks (TVSH 6%)', ['tvsh-agritourism']]],
    none: 'No TVSH to collect (confirmed exemption or unregistered seller)',
    t: [{ lang: 'sq', title: 'LLOGARI', tax: 'TVSH', reg: 'NIPT' }, { lang: 'en', title: 'RESTAURANT RECEIPT', tax: 'VAT', reg: 'NIPT' }],
  },
  AO: {
    name: 'Angola', currency: 'AOA', decimals: 2, minFlo: RASTER, registration: 'NIF',
    standard: 'General regime restaurant supply (IVA 14%)',
    r: [['standard', 'IVA', '14'], ['iva-restaurant', 'IVA', '7'], ['iva-simplified', 'IVA', '7'], ['iva-basic-food', 'IVA', '5'], ['iva-cabinda', 'IVA', '1']],
    c: [['restaurant_reduced', 'Hotel or restaurant meeting all Article 19 conditions (IVA 7%)', ['iva-restaurant']], ['simplified_regime', 'Simplified regime seller (IVA 7%)', ['iva-simplified']], ['basic_food', 'Listed basic food sold as goods (IVA 5%)', ['iva-basic-food']], ['cabinda', 'Eligible supply in Cabinda (IVA 1%)', ['iva-cabinda']]],
    none: 'No IVA to collect (exclusion regime or confirmed exemption)',
    t: [{ lang: 'pt', title: 'CONTA DO RESTAURANTE', tax: 'IVA', reg: 'NIF' }, { lang: 'pt', key: 'pt-simplificado', name: 'IVA - Regime Simplificado', title: 'IVA - REGIME SIMPLIFICADO', tax: 'IVA', reg: 'NIF' }, { lang: 'pt', key: 'pt-exclusao', name: 'IVA - Regime de Exclusão', title: 'IVA - REGIME DE EXCLUSÃO', tax: 'IVA', reg: 'NIF' }],
  },
  AM: {
    name: 'Armenia', currency: 'AMD', decimals: 2, minFlo: NON_LATIN, registration: 'TIN', pattern: '^\\d{8}$',
    standard: 'Restaurant supply by a VAT payer (VAT 20%)', r: [['standard', 'VAT', '20']], c: [],
    none: 'No VAT to collect (turnover tax payer or confirmed exemption)',
    t: [{ lang: 'en', title: 'RESTAURANT RECEIPT', tax: 'VAT', reg: 'TIN' }, { lang: 'hy', title: 'ՌԵՍՏՈՐԱՆԻ ՀԱՇԻՎ', tax: 'ԱԱՀ', reg: 'ՀՎՀՀ' }],
  },
  AU: {
    name: 'Australia', currency: 'AUD', decimals: 2, minFlo: LATIN, registration: 'ABN', pattern: '^\\d{2} ?\\d{3} ?\\d{3} ?\\d{3}$',
    standard: 'Dine-in, hot takeaway and other taxable food and drinks (GST 10%)',
    r: [['standard', 'GST', '10'], ['gst-free', 'GST-free', '0']],
    c: [['gst_free_food', 'GST-free food sold for consumption off the premises', ['gst-free']]],
    none: 'No GST to collect (seller not registered for GST)',
    t: [{ lang: 'en', title: 'TAX INVOICE', none: 'INVOICE', tax: 'GST', reg: 'ABN' }],
  },
  BO: {
    name: 'Bolivia', currency: 'BOB', decimals: 2, minFlo: RASTER, registration: 'NIT',
    standard: 'Restaurant supply (IVA 13% of the billed price)',
    r: [['standard', 'IVA 13%', '14.942529']], c: [], none: 'No IVA to collect (simplified regime or confirmed exemption)',
    t: [{ lang: 'es', title: 'CUENTA DE RESTAURANTE', tax: 'IVA 13%', reg: 'NIT' }],
  },
  CA: {
    name: 'Canada', currency: 'CAD', decimals: 2, minFlo: RASTER, registration: 'GST/HST number', pattern: '^\\d{9}(?: ?RT ?\\d{4})?$', exclusive: true,
    standard: 'GST 5%: AB, NT, NU, YT, and BC meals',
    r: [['standard', 'GST', '5'], ['hst-on', 'HST', '13'], ['hst-on-rebated', 'HST', '5'], ['hst-ns', 'HST', '14'], ['hst-atlantic', 'HST', '15'], ['gst-qc', 'GST/TPS', '5'], ['qst-qc', 'QST/TVQ', '9.975'], ['gst-provincial', 'GST', '5'], ['pst-bc-liquor', 'PST', '10'], ['pst-bc-soda', 'PST', '7'], ['pst-sk', 'PST', '6'], ['lct-sk', 'LCT', '10'], ['rst-mb', 'RST', '7']],
    c: [
      ['on_hst', 'Ontario (HST 13%)', ['hst-on']],
      ['on_small_meal', 'Ontario prepared food and drinks totalling $4.00 or less (HST 5% after rebate)', ['hst-on-rebated']],
      ['ns_hst', 'Nova Scotia (HST 14%)', ['hst-ns']],
      ['atlantic_hst', 'New Brunswick, Newfoundland and Labrador, PEI (HST 15%)', ['hst-atlantic']],
      ['qc_gst_qst', 'Quebec (GST 5% + QST 9.975%)', ['gst-qc', 'qst-qc']],
      ['bc_liquor', 'British Columbia liquor (GST 5% + PST 10%)', ['gst-provincial', 'pst-bc-liquor']],
      ['bc_soda', 'British Columbia soda beverages (GST 5% + PST 7%)', ['gst-provincial', 'pst-bc-soda']],
      ['sk_meal', 'Saskatchewan meals and non-alcoholic drinks (GST 5% + PST 6%)', ['gst-provincial', 'pst-sk']],
      ['sk_liquor', 'Saskatchewan alcohol (GST 5% + LCT 10%)', ['gst-provincial', 'lct-sk']],
      ['mb_rst', 'Manitoba meals and drinks (GST 5% + RST 7%)', ['gst-provincial', 'rst-mb']],
    ],
    none: 'No tax to collect (voluntary tip, zero-rated grocery or small supplier)',
    t: [{ lang: 'en', title: 'RECEIPT', tax: 'Tax', reg: 'GST/HST No.' }, { lang: 'fr', title: 'REÇU', tax: 'Taxes', reg: 'No TPS/TVH' }],
  },
  CH: {
    name: 'Switzerland', currency: 'CHF', decimals: 2, minFlo: RASTER, registration: 'UID', pattern: '^CHE-?\\d{3}\\.?\\d{3}\\.?\\d{3}(?: ?(?:MWST|TVA|IVA))?$',
    standard: 'Restaurant services and alcoholic drinks (8.1%)',
    r: [['standard', 'MWST/TVA/IVA', '8.1'], ['takeaway-reduced', 'MWST/TVA/IVA', '2.6'], ['lodging', 'MWST/TVA/IVA', '3.8']],
    c: [['takeaway_food', 'Takeaway or delivered food and non-alcoholic drinks (2.6%)', ['takeaway-reduced']], ['lodging', 'Overnight stay including breakfast (3.8%)', ['lodging']]],
    none: 'No VAT to collect (confirmed exemption or unregistered seller)',
    t: [{ lang: 'de', title: 'QUITTUNG', tax: 'MWST', reg: 'MWST-Nr.' }, { lang: 'fr', title: 'QUITTANCE', tax: 'TVA', reg: 'N° TVA' }, { lang: 'it', title: 'RICEVUTA', tax: 'IVA', reg: 'N. IVA' }],
  },
  CN: {
    name: 'China', currency: 'CNY', decimals: 2, minFlo: NON_LATIN, registration: '纳税人识别号', pattern: '^[0-9A-Z]{15,20}$',
    standard: 'Catering by a general taxpayer, including own-made takeaway (6%)',
    r: [['standard', '增值税', '6'], ['vat-small-scale', '增值税', '1'], ['vat-goods', '增值税', '13']],
    c: [['small_scale', 'Small-scale taxpayer (1% until 31 December 2027)', ['vat-small-scale']], ['resold_goods', 'Resold packaged goods taxed at 13%, general taxpayer', ['vat-goods']]],
    none: 'No VAT to collect (below the monthly threshold or confirmed exemption)',
    t: [{ lang: 'zh', title: '消费小票', tax: '增值税', reg: '税号', included: '含税' }],
  },
  CR: {
    name: 'Costa Rica', currency: 'CRC', decimals: 2, minFlo: RASTER, registration: 'Cédula', pattern: '^\\d{9,12}$',
    standard: 'Restaurant supply (IVA 13%)', r: [['standard', 'IVA', '13']],
    c: [['taxable_service', 'Service charge taxed at IVA 13%', ['standard']]], charges: { service_charge: ['Mandatory 10% table service, kept outside IVA', []] },
    none: 'No IVA to collect (simplified regime or confirmed exemption)',
    t: [{ lang: 'es', title: 'CUENTA DE RESTAURANTE', tax: 'IVA', reg: 'Cédula', service: 'Servicio 10%' }],
  },
  ES: {
    name: 'Spain', currency: 'EUR', decimals: 2, minFlo: RASTER, registration: 'NIF', pattern: '^(?:ES)?[A-Z0-9]\\d{7}[A-Z0-9]$',
    standard: 'Restaurant and catering services, drinks included (IVA 10%)',
    r: [['standard', 'IVA', '10'], ['iva-general', 'IVA', '21'], ['iva-super-reduced', 'IVA', '4'], ['igic', 'IGIC', '7'], ['ipsi-1', 'IPSI', '1'], ['ipsi-2', 'IPSI', '2'], ['ipsi-4', 'IPSI', '4']],
    c: [['iva_general', 'Takeaway alcohol and sweetened soft drinks, other goods (IVA 21%)', ['iva-general']], ['iva_basic_food', 'Listed basic food sold as goods, such as bread and milk (IVA 4%)', ['iva-super-reduced']], ['canarias', 'Canary Islands restaurant supply (IGIC 7%)', ['igic']], ['ipsi_1', 'Ceuta or Melilla at IPSI 1% (check the city ordinance)', ['ipsi-1']], ['ipsi_2', 'Ceuta or Melilla at IPSI 2% (check the city ordinance)', ['ipsi-2']], ['ipsi_4', 'Ceuta or Melilla at IPSI 4% (check the city ordinance)', ['ipsi-4']]],
    none: 'No IVA, IGIC or IPSI to collect (confirmed exemption)',
    t: [{ lang: 'es', title: 'FACTURA SIMPLIFICADA', tax: 'IVA', reg: 'NIF', included: 'IVA incluido' }, { lang: 'en', title: 'FACTURA SIMPLIFICADA', tax: 'IVA', reg: 'NIF' }],
  },
  ET: {
    name: 'Ethiopia', currency: 'ETB', decimals: 2, minFlo: NON_LATIN, registration: 'TIN', pattern: '^\\d{10}$',
    standard: 'Restaurant supply by a VAT-registered seller (VAT 15%)', r: [['standard', 'VAT', '15']], c: [],
    none: 'No VAT to collect (seller not registered or confirmed exemption)',
    t: [{ lang: 'en', title: 'RESTAURANT RECEIPT', tax: 'VAT', reg: 'TIN' }, { lang: 'am', title: 'የምግብ ቤት ደረሰኝ', tax: 'ተ.እ.ታ', reg: 'የግብር ከፋይ መለያ' }],
  },
  IQ: {
    name: 'Iraq', currency: 'IQD', decimals: 0, minFlo: NON_LATIN, registration: 'الرقم الضريبي',
    standard: 'Restaurant outside the deluxe and first-class sales tax (no tax)', standardRules: [],
    r: [['sales-tax', 'ضريبة المبيعات', '10']],
    c: [['classified_restaurant', 'Deluxe or first-class restaurant or hotel (sales tax 10%)', ['sales-tax']]],
    none: 'No sales tax to collect (confirmed status)',
    t: [{ lang: 'ar', title: 'فاتورة مطعم', tax: 'ضريبة المبيعات', reg: 'الرقم الضريبي', included: 'شامل الضريبة' }],
  },
  IR: {
    name: 'Iran', currency: 'IRR', decimals: 2, increment: '1', minFlo: NON_LATIN, registration: 'شماره اقتصادی',
    standard: 'Restaurant supply by a VAT-registered seller (10% in 1405)', r: [['standard', 'مالیات ارزش افزوده', '10']], c: [],
    none: 'No VAT to collect (seller not registered or confirmed exemption)',
    t: [{ lang: 'fa', title: 'صورتحساب رستوران', tax: 'مالیات ارزش افزوده', reg: 'شماره اقتصادی', included: 'شامل مالیات' }],
  },
  MV: {
    name: 'Maldives', currency: 'MVR', decimals: 2, minFlo: LATIN, registration: 'GST TIN',
    standard: 'General sector restaurant supply (GST 8%)', r: [['standard', 'GST', '8'], ['tgst', 'TGST', '17']],
    c: [['tourism_sector', 'Tourism sector establishment (TGST 17%)', ['tgst']]],
    none: 'No GST to collect (seller not registered or confirmed exemption)',
    t: [{ lang: 'en', title: 'TAX INVOICE', none: 'RECEIPT', tax: 'GST', reg: 'GST TIN' }],
  },
  NG: {
    name: 'Nigeria', currency: 'NGN', decimals: 2, minFlo: RASTER, registration: 'TIN',
    standard: 'Restaurant supply (VAT 7.5%)', r: [['standard', 'VAT', '7.5'], ['lagos-consumption', 'Consumption tax', '5']],
    c: [['lagos_restaurant', 'Lagos restaurant supply (VAT 7.5% + consumption tax 5%)', ['standard', 'lagos-consumption']]],
    none: 'No VAT to collect (small company or confirmed exemption)',
    t: [{ lang: 'en', title: 'TAX INVOICE', none: 'RECEIPT', tax: 'Tax', reg: 'TIN' }],
  },
  RW: {
    name: 'Rwanda', currency: 'RWF', decimals: 0, minFlo: RASTER, registration: 'TIN', pattern: '^\\d{9}$',
    standard: 'Restaurant supply by a VAT-registered seller (VAT 18%)', r: [['standard', 'VAT/TVA', '18']], c: [],
    none: 'No VAT to collect (seller not registered or confirmed exemption)',
    t: [{ lang: 'en', title: 'RESTAURANT RECEIPT', tax: 'VAT', reg: 'TIN' }, { lang: 'fr', title: 'REÇU DE RESTAURANT', tax: 'TVA', reg: 'TIN' }],
  },
  SD: {
    name: 'Sudan', currency: 'SDG', decimals: 2, minFlo: '3.14.0', registration: 'الرقم الضريبي',
    standard: 'Restaurant supply by a VAT-registered seller (VAT 17%)', r: [['standard', 'ضريبة القيمة المضافة', '17']], c: [],
    none: 'No VAT to collect (seller not registered or confirmed exemption)',
    t: [{ lang: 'ar', title: 'فاتورة ضريبية', none: 'إيصال مطعم', tax: 'ضريبة القيمة المضافة', reg: 'الرقم الضريبي', included: 'شامل الضريبة' }],
  },
  SV: {
    name: 'El Salvador', currency: 'USD', decimals: 2, minFlo: RASTER, registration: 'NIT / NRC',
    standard: 'Restaurant supply (IVA 13%)', r: [['standard', 'IVA', '13']],
    c: [['taxable_service', 'Service charge that is not a tip (IVA 13%)', ['standard']]], charges: { service_charge: ['Tip (propina), outside the IVA base', []] },
    none: 'No IVA to collect (seller not registered or confirmed exemption)',
    t: [{ lang: 'es', title: 'CUENTA DE RESTAURANTE', tax: 'IVA', reg: 'NIT / NRC', service: 'Propina' }],
  },
  TN: {
    name: 'Tunisia', currency: 'TND', decimals: 3, minFlo: NON_LATIN, registration: 'Matricule fiscal',
    standard: 'Restaurant and first-category café services, excluding alcohol (TVA 7%)',
    r: [['standard', 'TVA', '7'], ['tva-general', 'TVA', '19']],
    c: [['alcohol', 'Alcoholic drinks (TVA 19%)', ['tva-general']], ['general_rate', 'Other cafés and other general-rate sales (TVA 19%)', ['tva-general']]],
    none: 'No TVA to collect (flat-rate regime or confirmed exemption)',
    t: [{ lang: 'fr', title: 'NOTE DE RESTAURANT', tax: 'TVA', reg: 'Matricule fiscal' }, { lang: 'ar', title: 'فاتورة مطعم', tax: 'الأداء على القيمة المضافة', reg: 'المعرف الجبائي', included: 'شامل الأداء' }],
  },
  VN: {
    name: 'Vietnam', currency: 'VND', decimals: 0, minFlo: RASTER, registration: 'Mã số thuế', pattern: '^(?:\\d{10}(?:-\\d{3})?|\\d{12})$',
    effectiveFrom: '2025-07-01', effectiveTo: '2026-12-31', standard: 'Eligible food and restaurant supply until 31 December 2026 (VAT 8%)',
    r: [['standard', 'Thuế GTGT', '8'], ['vat-standard', 'Thuế GTGT', '10']],
    c: [['excise_goods', 'Alcohol and other excise goods (VAT 10%)', ['vat-standard']], ['standard_2027', 'Restaurant supply from 1 January 2027 (VAT 10%)', ['vat-standard']]],
    none: 'No VAT to collect (confirmed exemption or non-VAT seller)',
    t: [{ lang: 'vi', title: 'PHIẾU THANH TOÁN', tax: 'Thuế GTGT', reg: 'MST' }, { lang: 'en', title: 'RESTAURANT RECEIPT', tax: 'VAT', reg: 'Tax code' }],
  },
};

const INCLUDED = { en: 'Tax included', es: 'Impuestos incluidos', pt: 'IVA incluído', fr: 'Taxes comprises', de: 'inkl. MWST', it: 'IVA inclusa', sq: 'TVSH e përfshirë', vi: 'Đã gồm thuế GTGT', ar: 'شامل الضريبة', fa: 'شامل مالیات', zh: '含税', hy: 'Ներառյալ ԱԱՀ', am: 'ግብርን ጨምሮ' };

// Later versions, as changes to the 1.0.0 definition above. Keep every category
// and rule id: FloCafe refuses to update to a version that drops one.
const updates = {
  AL: [{
    version: '1.0.1', publishedAt: '2027-01-01', effectiveFrom: '2027-01-01', effectiveTo: undefined,
    standard: 'Restaurant supply (TVSH 21%)',
    r: [['standard', 'TVSH', '21'], ['tvsh-2027', 'TVSH', '21'], ['tvsh-agritourism', 'TVSH', '6']],
    c: [['standard_2027', 'Restaurant supply, same as standard (TVSH 21%)', ['tvsh-2027']], ['agritourism_food', 'Certified agritourism food, excluding drinks (TVSH 6%)', ['tvsh-agritourism']]],
  }],
  VN: [{
    version: '1.0.1', publishedAt: '2027-01-01', effectiveFrom: '2027-01-01', effectiveTo: undefined,
    standard: 'Restaurant supply (VAT 10%)',
    r: [['standard', 'Thuế GTGT', '10'], ['vat-standard', 'Thuế GTGT', '10']],
    c: [['excise_goods', 'Alcohol and other excise goods (VAT 10%)', ['vat-standard']], ['standard_2027', 'Restaurant supply, same as standard (VAT 10%)', ['vat-standard']]],
  }],
};

function versionsOf(code) {
  return ['1.0.0', ...(updates[code] || []).map((update) => update.version)];
}

function definition(code, version) {
  if (version === '1.0.0') return countries[code];
  const update = (updates[code] || []).find((candidate) => candidate.version === version);
  if (!update) throw new Error(`No ${code} pack version ${version}`);
  return { ...countries[code], ...update };
}

function buildPack(code, version = '1.0.0') {
  const meta = definition(code, version);
  const standardRules = meta.standardRules || ['standard'];
  const charge = (id, label) => {
    const override = meta.charges?.[id];
    return { id, label: override ? override[0] : label, ruleIds: override ? override[1] : standardRules };
  };
  const categories = [
    { id: 'standard', label: meta.standard, ruleIds: standardRules },
    charge('packaging', 'Packaging'),
    charge('delivery', 'Delivery'),
    charge('service_charge', 'Service charge'),
    { id: 'addon', label: 'Addon', ruleIds: standardRules },
    { id: 'unclassified', label: 'Unclassified', ruleIds: standardRules },
    ...meta.c.map(([id, label, ruleIds]) => ({ id, label, ruleIds })),
    { id: 'no_tax', label: meta.none, ruleIds: [] },
  ];
  return {
    schemaVersion: 1,
    id: `official-${code.toLowerCase()}`,
    publisher: 'FreeOpenSourcePOS',
    sourceType: 'official',
    version,
    country: code,
    jurisdiction: '*',
    currency: meta.currency,
    effectiveFrom: meta.effectiveFrom || PUBLISHED_AT,
    ...(meta.effectiveTo ? { effectiveTo: meta.effectiveTo } : {}),
    publishedAt: meta.publishedAt || PUBLISHED_AT,
    minFloVersion: meta.minFlo,
    taxPoint: 'finalized_at',
    inclusivePricingDefault: !meta.exclusive,
    registrationNumberLabel: meta.registration,
    ...(meta.pattern ? { registrationNumberFormat: { pattern: meta.pattern, description: `${meta.registration} format` } } : {}),
    categories,
    defaultCategories: { product: 'standard', packaging: 'packaging', delivery: 'delivery', service_charge: 'service_charge', addon: 'addon' },
    unclassifiedCategoryId: 'unclassified',
    rules: meta.r.map(([id, label, rate]) => ({
      id,
      label,
      type: 'percent',
      categoryIds: categories.filter((category) => category.ruleIds.includes(id)).map((category) => category.id),
      rate,
    })),
    taxRounding: { scope: 'document', method: 'half_up', decimalPlaces: meta.decimals, remainderAllocation: 'largest_remainder' },
    payableRounding: { increment: meta.increment || (meta.decimals === 0 ? '1' : `0.${'0'.repeat(meta.decimals - 1)}1`), method: 'half_up' },
  };
}

function widthProfile(columns, text, simple) {
  const narrow = columns <= 36;
  const itemWidth = columns - (narrow ? 14 : simple ? 16 : 24);
  return {
    columns,
    layout: {
      lineItems: {
        gap: 1,
        columns: [
          { key: 'item', label: text.item, width: itemWidth, align: 'left', wrap: true, maxLines: 2 },
          { key: 'quantity', label: text.qty, width: narrow ? 3 : 4, align: 'right' },
          ...(!simple && !narrow ? [{ key: 'rate', label: text.rate, width: 7, align: 'right' }] : []),
          { key: 'amount', label: narrow ? text.amt : text.sum, width: narrow ? 9 : 10, align: 'right' },
        ],
        detailLines: ['addons', 'specialInstructions'],
      },
      taxSummary: { labelWidth: columns - 10, amountWidth: 9 },
    },
  };
}

function buildTemplate(code, spec, simple) {
  const text = languages[spec.lang];
  const key = spec.key || spec.lang;
  return {
    id: `${code.toLowerCase()}.restaurant.receipt-${key}${simple ? '-simple' : ''}.v1`,
    displayName: `${countries[code].name} (${spec.lang.toUpperCase()}) ${spec.name || spec.title} — ${simple ? text.simple : text.detailed}`,
    country: code,
    jurisdiction: '*',
    paperColumns: [...PAPER_COLUMNS],
    renderer: { id: 'flocafe-thermal-receipt-template', version: 1 },
    templatePayload: {
      format: 'escpos-line-template-v1',
      widthProfiles: PAPER_COLUMNS.map((columns) => widthProfile(columns, text, simple)),
      header: { businessNameTransform: 'uppercase', taxTitleWhenTaxPresent: spec.title, titleWhenTaxAbsent: spec.none || spec.title },
      fields: { taxRegistrationNumberLabel: spec.reg },
      lineItems: { includeAddons: true, includeSpecialInstructions: true },
      totals: { showSubtotal: true, showDiscount: true, showTaxRegistrationNumber: 'when_tax_present_or_enabled', chargeRows: ['serviceCharge', 'deliveryCharge', 'packagingCharge'] },
      footer: { useConfiguredFooterNote: true, includePoweredByFloPOS: true, defaultMessage: text.thanks },
      labels: {
        subtotal: text.subtotal,
        discount: text.discount,
        tax: spec.tax,
        total: text.total,
        serviceCharge: spec.service || text.service,
        deliveryCharge: text.delivery,
        packagingCharge: text.packaging,
        taxIncluded: spec.included || INCLUDED[spec.lang],
        footerThanks: text.thanks,
      },
    },
  };
}

function buildWrapper(code, version = '1.0.0') {
  const pack = buildPack(code, version);
  return {
    schemaVersion: 1,
    artifactType: 'country-tax-pack-plugin',
    id: `tax-pack-${pack.id}`,
    displayName: `${countries[code].name} Official Tax Pack`,
    publisher: pack.publisher,
    version: pack.version,
    country: code,
    jurisdiction: pack.jurisdiction,
    publishedAt: pack.publishedAt,
    minFloVersion: pack.minFloVersion,
    taxPack: pack,
    printTemplates: countries[code].t.flatMap((spec) => [buildTemplate(code, spec, false), buildTemplate(code, spec, true)]),
  };
}

function run(root = path.resolve(__dirname, '..')) {
  const write = (file, value) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
  };
  for (const code of Object.keys(countries)) {
    for (const version of versionsOf(code)) {
      const wrapper = buildWrapper(code, version);
      const artifact = path.join(root, 'tax-packs', wrapper.taxPack.id, `v${version}`, 'plugin.json');
      if (!fs.existsSync(artifact)) write(artifact, wrapper);
      // The source pack follows the newest version and never moves backwards.
      const source = path.join(root, 'main', 'tax-packs', `${code.toLowerCase()}.json`);
      const current = fs.existsSync(source) ? JSON.parse(fs.readFileSync(source, 'utf8')).version : null;
      if (current === null || compareSemver(version, current) > 0) write(source, wrapper.taxPack);
    }
  }
}

if (require.main === module) run();

module.exports = { countries, updates, versionsOf, buildPack, buildWrapper, run };
