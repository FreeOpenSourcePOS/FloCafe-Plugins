# Brazil restaurant tax pack

`official-br@1.0.0` supports testing the 2026 IBS/CBS transition in a Brazilian
store on FloCafe 3.14.12 or newer. It uses BRL and accepts the format of legacy
numeric and new alphanumeric CNPJs, with or without punctuation. Registration
format validation checks the shape of the number. The detailed and simple
Brazilian Portuguese templates print a **recibo não fiscal** on 32, 36, 40, 42,
44, or 48 printable columns. [Receita Federal CNPJ guidance](https://www.gov.br/receitafederal/pt-br/acesso-a-informacao/acoes-e-programas/programas-e-atividades/cnpj-alfanumerico)

## 2026 trial calculations

The 2026 standard rates are 0.10% state IBS and 0.90% CBS. Article 348 waives
collection for taxpayers who meet the applicable reporting obligations and
excludes Simples Nacional operations from those trial rates. Existing taxes
continue during the trial. [LC 214/2025, arts. 343, 346 and 348](https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214compilado.htm) · [Joint reporting acts](https://www.gov.br/receitafederal/pt-br/acesso-a-informacao/acoes-e-programas/reforma-tributaria-do-consumo/legislacao/atos-conjuntos/)

| Opt-in category | State IBS | CBS | Example on a R$100.00 taxable base |
| --- | --- | --- | --- |
| `trial_restaurant_2026` | 0.06% | 0.54% | R$0.06 IBS and R$0.54 CBS |
| `trial_standard_2026` | 0.10% | 0.90% | R$0.10 IBS and R$0.90 CBS |

The first category applies the 40% reduction for eligible food and
non-alcoholic drinks prepared at a bar, restaurant, or snack bar. Alcohol,
unprepared third-party food and non-alcoholic drinks, and specified contracted
meal supply to businesses fall outside that regime. The full-rate category is
for transactions independently confirmed to have no other reduction or
exemption. Article 274 excludes qualifying tips of up to 15% passed on to
workers, subject to lawful withholding, and eligible platform delivery or
intermediation charges withheld from the restaurant. [LC 214/2025, arts. 273–276 and 348](https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214compilado.htm)

In a test store, install the pack, explicitly activate it, and assign a trial
category only to a test item. To reproduce the table, use tax-exclusive pricing
with the independently determined taxable base as the item price. Every
default category applies zero trial tax. The pack does not determine the fiscal
base from a menu price or automatically classify tips, discounts, platform
deductions, merchandise, or merchant regimes.

Use these categories for simulated 2026 transactions only. The pack records
December 31, 2026 as its effective end date. FloCafe 3.14.12 does not enforce
that date in the tax engine, so deactivate the pack before using the test store
for 2027 transactions. For production checkout, configure the merchant's
applicable tax treatment separately. ICMS depends on state and regime. For
example, São Paulo's optional 4% special restaurant regime is based on monthly
gross revenue for eligible businesses. PIS/Cofins, ISS where applicable, and
Simples Nacional assessments are outside the pack's scope. [São Paulo ICMS decree](https://legislacao.fazenda.sp.gov.br/Paginas/dec51597.aspx) · [Receita Federal transition overview](https://www.gov.br/receitafederal/pt-br/acesso-a-informacao/acoes-e-programas/reforma-tributaria-do-consumo/entenda/entenda-a-reforma-tributaria-do-consumo/)

## From 2027

IBS in 2027 and 2028 starts at a combined 0.10% before applicable reductions,
split equally between state and municipal components. CBS replaces PIS/Cofins,
with a 0.10 percentage-point transition reduction to its applicable rate.
The Tribunal de Contas da União calculated a 2027 CBS reference rate of 11.3%
and sent it to the Senate. That reference rate is separate from the rate
applied to a specific sale. ICMS and ISS transition out from 2029 through 2032
and end in 2033. Simples Nacional businesses may, subject to applicable
conditions, opt for the regular IBS/CBS regime. The 1.0.0 pack contains 2026
trial rates only. [LC 214/2025, arts. 344, 347 and 349](https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214compilado.htm) · [Senate update](https://www12.senado.leg.br/noticias/materias/2026/11/10/senado-recebe-acordao-do-tcu-que-propoe-aliquota-de-11-3-para-a-cbs) · [Receita Federal Simples Nacional guidance](https://www.gov.br/receitafederal/pt-br/assuntos/noticias/2026/setembro/simples-nacional-2027-entenda-os-novos-prazos-e-faca-sua-escolha-com-consciencia-e-tranquilidade/)

Brazilian fiscal issuance requires a separate integration for applicable
documents such as NFC-e (model 65) or NF-e (model 55). The pack provides
thermal print layouts and offline rate calculations. Fiscal XML generation,
signing, submission, and SEFAZ authorization remain outside its scope.
[Official NF-e/NFC-e technical notes](https://www.nfe.fazenda.gov.br/portal/listaConteudo.aspx?tipoConteudo=04BIflQt1aY%3D)
