import { test, expect } from '@playwright/test';
import { isItMortgageRegionEligible, MORTGAGE_REGIONS, mortgageRegionGroup, mortgageRegionLabel, searchMortgageRegions } from '../src/components/mortgage-regions';
import { getMortgageProgram, subsidizedLimit } from '../src/lib/mortgage/programs';

test('region search uses word prefixes and all four capital regions get capital limits', () => {
  expect(MORTGAGE_REGIONS).toHaveLength(89);
  expect(new Set(MORTGAGE_REGIONS).size).toBe(89);
  expect(searchMortgageRegions(' Ар ')).toEqual(['Архангельская область']);
  expect(searchMortgageRegions('мос обл')).toEqual(['Московская область']);
  expect(searchMortgageRegions('якут')).toEqual(['Республика Саха (Якутия)']);
  expect(searchMortgageRegions('несуществующий')).toEqual([]);
  expect(mortgageRegionLabel('Кемеровская область — Кузбасс')).toBe('Кемеровская область');
  expect(searchMortgageRegions('ХМАО')).toEqual(['Ханты-Мансийский автономный округ — Югра']);
  expect(searchMortgageRegions('ханты манс')).toEqual(searchMortgageRegions('ХМАО'));
  expect(searchMortgageRegions('Ямало')).toEqual(searchMortgageRegions('ЯНАО'));
  expect(mortgageRegionLabel(searchMortgageRegions('ненецкий')[0]!)).toBe('Ненецкий АО');
  const capitals = ['Москва', 'Московская область', 'Санкт-Петербург', 'Ленинградская область'];
  for (const name of MORTGAGE_REGIONS) {
    const group = mortgageRegionGroup(name);
    expect(group).toBe(capitals.includes(name) ? 'msk' : 'nn');
    for (const children of [1, 2, 3]) {
      expect(subsidizedLimit(getMortgageProgram('family'), group, children)).toBe(
        (capitals.includes(name) ? [12, 15, 18] : [6, 8, 10])[children - 1]! * 1e6,
      );
    }
  }
});

for (const route of ['/family-mortgage']) {
test(`region selection preserves house price and the fixed 3.9% payment: ${route}`, async ({ page }) => {
  await page.goto(route);
  const calc = page.locator('#mortgage-calc');
  const region = calc.getByRole('combobox', { name: 'Регион строительства' });
  await expect(region).toBeEnabled();
  const price = calc.getByRole('textbox', { name: 'Стоимость дома' });
  const initialPrice = await price.inputValue();
  const initialPayment = await calc.locator(".mortgage-calc__hero-num").innerText();
  await region.click();
  await expect(region).toHaveAttribute('aria-expanded', 'true');
  await region.fill('Ар');
  await expect(page.getByRole('option')).toHaveCount(1);
  await expect(page.getByRole('option')).toHaveText('Архангельская область');
  await region.press('Enter');
  await expect(region).toHaveValue('Архангельская область');
  await region.fill('Лен');
  await region.press('Enter');
  await expect(region).toHaveValue('Ленинградская область');
  // The initial partner program has one fixed rate and this loan fits both regional limits.
  await expect(calc.locator(".mortgage-calc__hero-num")).toHaveText(initialPayment);
  await expect(price).toHaveValue(initialPrice);
  await region.fill('неттакогорегиона');
  await expect(page.getByRole('status').filter({ hasText: 'Регион не найден' })).toBeVisible();
  await region.press('Escape');
  await expect(region).toHaveValue('Ленинградская область');
});


}

test('IT mortgage excludes only the two federal cities', () => {
  expect(MORTGAGE_REGIONS.filter(name => !isItMortgageRegionEligible(name))).toEqual(['Москва', 'Санкт-Петербург']);
});

test('the IT quote is unavailable in both cities but works in their oblasts', async ({ page }) => {
  await page.goto('/family-mortgage');
  const calc = page.locator('#mortgage-calc');
  const picker = calc.getByRole('button', { name: 'Показать регионы' });
  const result = calc.locator('.mortgage-calc__result');
  const notice = result.getByText('ИТ-ипотека недоступна для строительства', { exact: false });
  const payment = result.locator('.mortgage-calc__hero-num');
  const it = calc.getByRole('button', { name: /^IT\s/ });
  const select = async (name: string) => {
    await picker.click();
    await calc.getByRole('option', { name, exact: true }).click();
    await expect(calc.getByRole('combobox', { name: 'Регион строительства' })).toHaveValue(name);
  };

  // Same city is still valid for non-IT programs; test switching program after selection.
  await select('Москва');
  await expect(payment).toBeVisible();
  await it.click();
  await expect(notice).toBeVisible();
  await expect(payment).toHaveCount(0);
  await expect(result.getByRole('button', { name: 'Рассчитать ипотеку' })).toHaveCount(0);

  await select('Московская область');
  await expect(notice).toHaveCount(0);
  await expect(payment).toBeVisible();

  await select('Санкт-Петербург');
  await expect(notice).toBeVisible();
  await expect(payment).toHaveCount(0);
  await expect(result.getByRole('button', { name: 'Рассчитать ипотеку' })).toHaveCount(0);

  await select('Ленинградская область');
  await expect(notice).toHaveCount(0);
  await expect(payment).toBeVisible();
});
