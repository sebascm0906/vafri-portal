import {afterEach,describe,it,expect,vi} from 'vitest';
import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {ProductPicker} from './ProductPicker';
afterEach(cleanup);
const options=[{id:1,name:'Balata',code:'B1',uom:'Pieza',available:0},{id:2,name:'Disco',code:'D2',uom:'Pieza',available:5}];
const base={query:'',resultsQuery:'',options,onQueryChange:vi.fn(),onSelect:vi.fn()};
function open(){const input=screen.getByRole('combobox');fireEvent.focus(input);return input;}
describe('ProductPicker',()=>{
 it('notifies each keystroke and renders zero stock as selectable',()=>{const onQueryChange=vi.fn();render(<ProductPicker {...base} onQueryChange={onQueryChange}/>);const input=open();expect(screen.getAllByRole('option')).toHaveLength(2);fireEvent.change(input,{target:{value:'b'}});fireEvent.change(input,{target:{value:'ba'}});expect(onQueryChange.mock.calls).toEqual([['b'],['ba']]);});
 it('Tab selects first result and invokes focus callback without submitting',()=>{const onSelect=vi.fn(()=>screen.getByLabelText('Cantidad').focus());const submit=vi.fn();render(<form onSubmit={submit}><ProductPicker {...base} onSelect={onSelect}/><input aria-label="Cantidad"/></form>);const input=open();expect(fireEvent.keyDown(input,{key:'Tab'})).toBe(false);expect(onSelect).toHaveBeenCalledWith(options[0]);expect(document.activeElement).toBe(screen.getByLabelText('Cantidad'));expect(submit).not.toHaveBeenCalled();});
 it('arrows select the highlighted result with Enter',()=>{const onSelect=vi.fn();render(<ProductPicker {...base} onSelect={onSelect}/>);const input=open();fireEvent.keyDown(input,{key:'ArrowDown'});fireEvent.keyDown(input,{key:'Enter'});expect(onSelect).toHaveBeenCalledWith(options[1]);});
 it.each([{query:'new',resultsQuery:'old'},{loading:true},{disabled:true},{error:'No disponible'}])('cannot select stale, loading, disabled or failed results %j',extra=>{const onSelect=vi.fn();render(<ProductPicker {...base} {...extra} onSelect={onSelect}/>);const input=open();fireEvent.keyDown(input,{key:'Tab'});expect(onSelect).not.toHaveBeenCalled();expect(screen.queryAllByRole('option')).toHaveLength(0);});
 it('Shift Tab and Escape leave selection untouched',()=>{const onSelect=vi.fn();render(<ProductPicker {...base} onSelect={onSelect}/>);const input=open();expect(fireEvent.keyDown(input,{key:'Tab',shiftKey:true})).toBe(true);fireEvent.keyDown(input,{key:'Escape'});fireEvent.keyDown(input,{key:'Tab'});expect(onSelect).not.toHaveBeenCalled();});
 it('allows pointer selection without submitting',()=>{const onSelect=vi.fn();render(<ProductPicker {...base} onSelect={onSelect}/>);open();fireEvent.click(screen.getAllByRole('option')[1]);expect(onSelect).toHaveBeenCalledWith(options[1]);});
 it('composition does not select or submit',()=>{const onSelect=vi.fn();render(<ProductPicker {...base} onSelect={onSelect}/>);const input=open();fireEvent.compositionStart(input);fireEvent.keyDown(input,{key:'Enter'});fireEvent.keyDown(input,{key:'Tab'});expect(onSelect).not.toHaveBeenCalled();});
 it('empty results let Tab proceed normally',()=>{render(<ProductPicker {...base} options={[]}/>);expect(fireEvent.keyDown(open(),{key:'Tab'})).toBe(true);expect(screen.getByRole('status').textContent).toContain('Sin resultados');});
});

it('real keyboard Tab transfers focus to quantity exactly once',async()=>{
 const user=userEvent.setup();const onSelect=vi.fn(()=>screen.getByLabelText('Cantidad').focus());
 render(<><ProductPicker {...base} onSelect={onSelect}/><input aria-label="Cantidad"/></>);
 await user.click(screen.getByRole('combobox'));await user.tab();
 expect(document.activeElement).toBe(screen.getByLabelText('Cantidad'));expect(onSelect).toHaveBeenCalledTimes(1);
});
it('new query resets the previous highlighted selection',()=>{
 const onSelect=vi.fn();const view=render(<ProductPicker {...base} onSelect={onSelect}/>);const input=open();
 fireEvent.keyDown(input,{key:'ArrowDown'});
 view.rerender(<ProductPicker {...base} query="B" resultsQuery="B" onSelect={onSelect}/>);
 fireEvent.keyDown(input,{key:'Tab'});expect(onSelect).toHaveBeenCalledWith(options[0]);
});
it('scrolls highlighted option into view for a long list',()=>{
 const scroll=vi.fn();const original=HTMLElement.prototype.scrollIntoView;HTMLElement.prototype.scrollIntoView=scroll;
 try{render(<ProductPicker {...base}/>);const input=open();scroll.mockClear();fireEvent.keyDown(input,{key:'ArrowDown'});expect(scroll).toHaveBeenCalledWith({block:'nearest'});}finally{HTMLElement.prototype.scrollIntoView=original;}
});
