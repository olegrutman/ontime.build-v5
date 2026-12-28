import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QuantityPanel } from '@/components/po-wizard-v2/QuantityPanel';
import { StepByStepFilter, type StepByStepFilterHandle } from '@/components/po-wizard-v2/StepByStepFilter';
import { createRef } from 'react';
import { CATEGORY_FUNNELS } from '@/lib/categoryFunnels';
import type { CatalogProduct } from '@/types/poWizardV2';

const query = vi.hoisted(() => ({ eq: vi.fn(), match: vi.fn(), select: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: () => query } }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });
const product = {
  id: 'box', supplier_sku: 'OTB-00689', name: 'Connector', description: 'Connector',
  category: 'Hardware', bundle_type: 'Box', bundle_qty: 25, uom_default: 'EA',
} as CatalogProduct;

describe('catalog package quantities', () => {
  it('focused ordering preserves two 14-foot LVL pieces as 28 linear feet without introducing a price', () => {
    const add = vi.fn();
    render(<QuantityPanel product={{ ...product, id: 'lvl', category: 'Engineered', uom_default: 'LF', bundle_type: null, bundle_qty: null }} workspaceMode focusedMode onAdd={add} onClose={() => {}} />);
    const fields = screen.getAllByRole('spinbutton');
    fireEvent.change(fields[0]!, { target: { value: '2' } });
    fireEvent.change(fields[1]!, { target: { value: '14' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to PO' }));
    expect(add.mock.calls[0]![0]).toMatchObject({ catalog_item_id: 'lvl', quantity: 2, length_ft: 14, computed_lf: 28, unit_price: null, is_engineered: true });
  });
  it('starts at 294 pieces and steps one entire bundle to 588 and back', () => {
    const add = vi.fn();
    render(<QuantityPanel product={{ ...product, bundle_type: 'Bundle', bundle_qty: 294 }} onAdd={add} onClose={() => {}} />);
    expect((screen.getByRole('spinbutton') as HTMLInputElement).value).toBe('294');
    fireEvent.click(screen.getByRole('button', { name: 'Add one package' }));
    expect((screen.getByRole('spinbutton') as HTMLInputElement).value).toBe('588');
    fireEvent.click(screen.getByRole('button', { name: 'Remove one package' }));
    expect((screen.getByRole('spinbutton') as HTMLInputElement).value).toBe('294');
    expect(screen.getByRole('button', { name: 'Remove one package' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Add to PO' }));
    expect(add.mock.calls[0]![0]).toMatchObject({ quantity: 294, bundle_count: 294, unit_mode: 'BUNDLE' });
  });
  it('adds two boxes of 25 as 50 base units, without losing package mode', () => {
    const add = vi.fn();
    render(<QuantityPanel product={product} onAdd={add} onClose={() => {}} />);
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '50' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to PO' }));
    expect(add.mock.calls[0]![0]).toMatchObject({ quantity: 50, uom: 'EA', unit_mode: 'BUNDLE', bundle_count: 25 });
  });
  it('preserves two boxes when reopening an existing 50-unit line', () => {
    const update = vi.fn();
    render(<QuantityPanel product={product} onAdd={() => {}} onUpdate={update} onClose={() => {}}
      editingItem={{ id: 'line', catalog_item_id: 'box', supplier_sku: 'OTB-00689', name: 'Connector', specs: '', quantity: 50, unit_mode: 'BUNDLE', uom: 'EA', unit_price: 2 }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Update Item' }));
    expect(update.mock.calls[0]![0]).toMatchObject({ quantity: 50, line_total: 100, unit_mode: 'BUNDLE' });
  });
  it('orders individual units without package multiplication', () => {
    const add = vi.fn();
    render(<QuantityPanel product={product} onAdd={add} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Individual' }));
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to PO' }));
    expect(add.mock.calls[0]![0]).toMatchObject({ quantity: 2, unit_mode: 'EACH' });
  });
});

describe('catalog funnel candidate scope', () => {
  it('only discovers active items for the selected supplier, excluding retired-only dimensions', async () => {
    const matches: Record<string, string>[] = [];
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.match.mockImplementation((scope) => {
      matches.push(scope);
      return Promise.resolve({ data: [{ dimension: '2×4' }], count: 1 });
    });
    render(<StepByStepFilter supplierId="master" category="FramingLumber" secondaryCategory={null}
      onComplete={() => {}} onBack={() => {}} onClose={() => {}} fixedSequence={['dimension']} />);
    await waitFor(() => expect(query.match).toHaveBeenCalledTimes(2));
    expect(query.eq.mock.calls).toEqual([['is_active', true], ['is_active', true]]);
    expect(matches).toEqual([{ supplier_id: 'master', category: 'FramingLumber' }, { supplier_id: 'master', category: 'FramingLumber' }]);
  });
});
describe('single-option funnel steps', () => {
  it('editing an earlier workspace choice clears later selections before completing again', async () => {
    const complete = vi.fn();
    const ref = createRef<StepByStepFilterHandle>();
    const sequence = ['dimension', 'length'];
    query.select.mockReturnValue(query); query.eq.mockReturnValue(query);
    query.match.mockImplementation(scope => Promise.resolve({ data: !scope.dimension
      ? [{ dimension: '2×4' }, { dimension: '6×6' }]
      : [{ length: '10 ft' }, { length: '12 ft' }], count: 2 }));
    render(<StepByStepFilter ref={ref} supplierId="master" category="FramingLumber" secondaryCategory={null}
      onComplete={complete} onBack={() => {}} onClose={() => {}} fixedSequence={sequence} />);
    fireEvent.click(await screen.findByRole('button', { name: /2×4/ }));
    fireEvent.click(await screen.findByRole('button', { name: /10 ft/ }));
    expect(complete).toHaveBeenLastCalledWith({ dimension: '2×4', length: '10 ft' });
    act(() => ref.current?.editField('dimension'));
    fireEvent.click(await screen.findByRole('button', { name: /6×6/ }));
    fireEvent.click(await screen.findByRole('button', { name: /12 ft/ }));
    expect(complete).toHaveBeenLastCalledWith({ dimension: '6×6', length: '12 ft' });
    expect(complete).toHaveBeenCalledTimes(2);
  });
  it('asks lumber type first and carries that raw type through size, length and species', async () => {
    expect(CATEGORY_FUNNELS["FRAMING_LUMBER"]!.funnelFields).toEqual(['secondary_category', 'dimension', 'length', 'wood_species']);
    const complete = vi.fn();
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.match.mockImplementation(scope => Promise.resolve({ data: !scope.secondary_category
      ? [{ secondary_category: 'Framing Lumber' }, { secondary_category: 'Posts & Timbers' }]
      : !scope.dimension ? [{ dimension: '6×6' }, { dimension: '8×8' }]
      : !scope.length ? [{ length: '12 ft' }] : [{ wood_species: 'Doug Fir' }], count: 2 }));
    render(<StepByStepFilter supplierId="master" category="FramingLumber" secondaryCategory={null}
      onComplete={complete} onBack={() => {}} onClose={() => {}} fixedSequence={CATEGORY_FUNNELS["FRAMING_LUMBER"]!.funnelFields} />);
    fireEvent.click(await screen.findByRole('button', { name: /Structural Timbers & Posts/ }));
    fireEvent.click(await screen.findByRole('button', { name: /6×6/ }));
    await waitFor(() => expect(complete).toHaveBeenCalledWith({ secondary_category: 'Posts & Timbers', dimension: '6×6', length: '12 ft', wood_species: 'Doug Fir' }));
    expect(query.match).toHaveBeenCalledWith({ supplier_id: 'master', category: 'FramingLumber', secondary_category: 'Posts & Timbers' });
  });

  it('Back clears the terminal choice so a different lumber type cannot inherit its dimension', async () => {
    const complete = vi.fn();
    const ref = createRef<StepByStepFilterHandle>();
    const sequence = ['secondary_category', 'dimension'];
    query.select.mockReturnValue(query); query.eq.mockReturnValue(query);
    query.match.mockImplementation(scope => Promise.resolve({ data: !scope.secondary_category
      ? [{ secondary_category: 'STUDS' }, { secondary_category: 'POST/TIMBER' }]
      : [{ dimension: '2×4' }, { dimension: '6×6' }], count: 2 }));
    render(<StepByStepFilter ref={ref} supplierId="master" category="FramingLumber" secondaryCategory={null}
      onComplete={complete} onBack={() => {}} onClose={() => {}} fixedSequence={sequence} />);
    fireEvent.click(await screen.findByRole('button', { name: /Studs/ }));
    fireEvent.click(await screen.findByRole('button', { name: /2×4/ }));
    ref.current?.goBack();
    fireEvent.click(await screen.findByRole('button', { name: /Posts & Timbers/ }));
    await screen.findByRole('button', { name: /6×6/ });
    expect(query.match).toHaveBeenLastCalledWith({ supplier_id: 'master', category: 'FramingLumber', secondary_category: 'POST/TIMBER' });
  });

  it('Back exits instead of re-asking an automatically applied lumber type', async () => {
    const back = vi.fn();
    const ref = createRef<StepByStepFilterHandle>();
    const sequence = ['secondary_category', 'dimension'];
    query.select.mockReturnValue(query); query.eq.mockReturnValue(query);
    query.match.mockImplementation(scope => Promise.resolve({ data: !scope.secondary_category
      ? [{ secondary_category: 'STUDS' }] : [{ dimension: '2×4' }, { dimension: '2×6' }], count: 2 }));
    render(<StepByStepFilter ref={ref} supplierId="master" category="FramingLumber" secondaryCategory={null}
      onComplete={() => {}} onBack={back} onClose={() => {}} fixedSequence={sequence} />);
    await screen.findByRole('button', { name: /2×4/ });
    ref.current?.goBack();
    expect(back).toHaveBeenCalledOnce();
  });

  it('auto-applies a step with exactly one option and completes without asking', async () => {
    const complete = vi.fn();
    query.select.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.match.mockResolvedValue({ data: [{ length: '12' }], count: 1 });
    render(<StepByStepFilter supplierId="master" category="Exterior" secondaryCategory="Siding & Exterior Panels"
      onComplete={complete} onBack={() => {}} onClose={() => {}} fixedSequence={['length']} />);
    await waitFor(() => expect(complete).toHaveBeenCalledWith({ length: '12' }));
  });

  it('Back skips auto-applied steps and lands on the last real choice', async () => {
    const { computeBackStep } = await import('@/components/po-wizard-v2/StepByStepFilter');
    const seq = ['manufacturer', 'dimension', 'length'];
    // length was auto-applied (single option): Back from the end lands on dimension
    expect(computeBackStep(seq, new Set(['length']), 2)).toBe(1);
    // both trailing steps auto-applied: Back lands on manufacturer
    expect(computeBackStep(seq, new Set(['dimension', 'length']), 2)).toBe(0);
    // nothing auto-applied: normal one-step back
    expect(computeBackStep(seq, new Set(), 2)).toBe(1);
  });
});

describe('structural steel steps', () => {
  const steel = CATEGORY_FUNNELS["STRUCTURAL"];
  const mockSteel = () => {
    let field = '';
    query.select.mockImplementation((f: string) => { field = f; return query; });
    query.eq.mockReturnValue(query);
    query.match.mockImplementation(async (filters: Record<string, string>) => {
      if (field === 'secondary_category') return { data: [{ secondary_category: 'I-BEAM' }, { secondary_category: 'I-BEAM' }, { secondary_category: 'COLUMN' }], count: 3 };
      const beam = filters["secondary_category"] === 'I-BEAM';
      if (field === 'dimension') return { data: beam ? [{ dimension: null }, { dimension: null }] : [{ dimension: '5"' }, { dimension: '3"' }, { dimension: '3.5"' }] };
      if (field === 'depth') return { data: beam ? [{ depth: 'W16' }, { depth: 'W14' }, { depth: 'W14' }, { depth: 'W12' }] : [{ depth: null }] };
      return { data: [], count: 64 };
    });
  };
  const renderSteel = (complete: (f: Record<string, string>) => void) => render(<StepByStepFilter supplierId="master" category="Structural" secondaryCategory={null}
    onComplete={complete} onBack={() => {}} onClose={() => {}} fixedSequence={steel!.funnelFields} fieldLabels={steel!.fieldLabels} naturalOrder={steel!.naturalOrder} />);

  it('asks steel type, then beam depth in size order, skipping the size step beams do not have', async () => {
    const complete = vi.fn();
    mockSteel();
    renderSteel(complete);
    await screen.findByRole('heading', { name: 'Select Steel Type' });
    fireEvent.click(await screen.findByRole('button', { name: /I-Beams/ }));
    await screen.findByRole('heading', { name: 'Select Beam Depth' });
    const depths = (await screen.findAllByRole('button', { name: /^W\d\d/ })).map(b => b.textContent?.match(/W\d\d/)?.[0]);
    expect(depths).toEqual(['W12', 'W14', 'W16']);
    fireEvent.click(screen.getByRole('button', { name: /^W14/ }));
    expect(complete).toHaveBeenCalledWith({ secondary_category: 'I-BEAM', depth: 'W14' });
  });
  it('asks columns for their size and finishes without a beam depth step', async () => {
    const complete = vi.fn();
    mockSteel();
    renderSteel(complete);
    fireEvent.click(await screen.findByRole('button', { name: /Columns/ }));
    await screen.findByRole('heading', { name: 'Select Size' });
    expect((await screen.findAllByRole('button', { name: /^\d.*"/ })).map(b => b.textContent?.match(/^[\d.]+"/)?.[0])).toEqual(['3"', '3.5"', '5"']);
    fireEvent.click(await screen.findByRole('button', { name: /^3\.5"/ }));
    await waitFor(() => expect(complete).toHaveBeenCalledWith({ secondary_category: 'COLUMN', dimension: '3.5"' }));
  });
});

describe('window trim quantities', () => {
  const trimProduct = {
    ...product,
    id: 'trim-1',
    name: 'LP SmartSide Exterior Trim 1x4x16\'',
    description: 'LP SmartSide Exterior Trim 1x4x16\'',
    category: 'Exterior',
    bundle_type: null,
    bundle_qty: null,
    uom_default: 'EA',
  } as CatalogProduct;

  it('applies five windows as seven individual 16-foot boards', () => {
    const add = vi.fn();
    render(<QuantityPanel product={trimProduct} trimWindowCount={5} onAdd={add} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Use 7 pieces' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add to PO' }));
    expect(add.mock.calls[0]![0]).toMatchObject({ quantity: 7, unit_mode: 'EACH', uom: 'EA' });
  });

  it('rounds seven calculated pieces up to one whole ten-piece bundle and explains the overage', () => {
    const add = vi.fn();
    render(<QuantityPanel product={{ ...trimProduct, bundle_type: 'Bundle', bundle_qty: 10 }} trimWindowCount={5} onAdd={add} onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Use 7 pieces' }));
    expect(screen.getByRole('status')).toHaveTextContent('Calculator requested 7 pieces. Ordering 10 pieces (1 bundle × 10)');
    fireEvent.click(screen.getByRole('button', { name: 'Add to PO' }));
    expect(add.mock.calls[0]![0]).toMatchObject({ quantity: 10, unit_mode: 'BUNDLE', bundle_count: 10 });
  });

  it('does not show the calculator for non-trim products', () => {
    render(<QuantityPanel product={product} trimWindowCount={5} onAdd={() => {}} onClose={() => {}} />);
    expect(screen.queryByRole('region', { name: 'Window trim calculator' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Use 7 pieces' })).not.toBeInTheDocument();
  });
});
