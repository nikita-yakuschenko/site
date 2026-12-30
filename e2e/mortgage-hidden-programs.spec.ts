import { test, expect } from '@playwright/test';
import { createElement } from 'react';
import { bindReactContent } from '../src/lib/cms/react-content';
import { MORTGAGE_PROGRAMS, isMortgageProgramHidden, visibleMortgageProgramId } from '../src/lib/mortgage/programs';

test('IT-ипотека скрыта из карточек и калькулятора, адрес остаётся', () => {
  expect(isMortgageProgramHidden('it')).toBe(true);
  expect(isMortgageProgramHidden('family39')).toBe(false);
  expect(MORTGAGE_PROGRAMS.filter((p) => p.id !== 'rural' && !isMortgageProgramHidden(p.id)).map((p) => p.id)).toEqual([
    'family39',
    'family',
    'market',
  ]);
  expect(visibleMortgageProgramId('it')).toBe('family39');
  expect(visibleMortgageProgramId('market')).toBe('market');
});

test('сохранённая в CMS старая ставка 6% не перебивает ставку карточки', () => {
  const rate = createElement('strong', { 'data-cms-content-connected': '' }, '3,9%');
  const { content } = bindReactContent('K', createElement('div', null, rate), [
    { key: 'K.content.0.children.0', text: '6%' },
  ]);
  const strong = (content as { props: { children: { props: { children: string } } } }).props.children;
  expect(strong.props.children).toBe('3,9%');
});
