import {afterEach,expect,it} from 'vitest';
import {cleanup,render} from '@testing-library/react';
import {Clave} from './Slip';
import {parseRequest} from './contract';
import {requestFixture,sellerScope} from './fixtures';
import {initialLines} from './preparation';
afterEach(cleanup);
const name='[VAFRI-0142921] 1429B · MERCEDES BENZ PANORAMICO (SOBREMEDIDA 4.7MM) (Mercedes Benz Panorámico)';
it('muestra la fórmula aunque el nombre no la traiga (SOL-00043)',()=>{
 const {container}=render(<Clave name={name} code="VAFRI-0142921" catalogKey="0142921" formula="VFC" brand="VAFRI"/>);
 expect(container.textContent).toContain('Fórmula VFC');expect(container.textContent).toContain('1429B · MERCEDES');expect(container.textContent).not.toContain('VAFRI-0142921');
});
it('muestra la clave directa en vez de la compuesta, con su marca (SOL-00049)',()=>{
 const {container}=render(<Clave name="[CAT-VAFRI-63-FV-2D187D] 2D187D · TACON" code="CAT-VAFRI-63-FV-2D187D" catalogKey="2D187D" brand="FV"/>);
 expect(container.textContent).toBe('2D187D2D187D · TACONFV');
});
it('sin datos de catálogo se ve igual que antes',()=>{
 const {container}=render(<Clave name="[P] Producto" code="P"/>);expect(container.textContent).toBe('PProducto');
});
it('la respuesta acepta los datos nuevos, rechaza tipos raros y llegan a la preparación',()=>{
 const raw=structuredClone(requestFixture) as unknown as {originalLines:object[];fractions:{originalLines:object[];draftLines:object[]}[]};
 const extra={catalogKey:'0142921',brand:'VAFRI',formula:'VFC'};
 for(const l of [raw.originalLines,raw.fractions[0].originalLines,raw.fractions[0].draftLines])Object.assign(l[0],extra);
 expect(initialLines(parseRequest(raw,sellerScope).fractions[0])[0]).toMatchObject(extra);
 Object.assign(raw.originalLines[0],{formula:7});expect(()=>parseRequest(raw,sellerScope)).toThrow();
});
