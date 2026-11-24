import React from 'react';import {cleanup,render,screen} from '@testing-library/react';import {afterEach,expect,it} from 'vitest';import {MiniSummary} from './MiniSummary';
afterEach(cleanup);
it('warns incomplete location coverage even when every quantity is convertible to pieces',()=>{
 render(<MiniSummary configurationStatus="partial" summary={{piecesComplete:true,pieceTotals:{quantity:12,reserved:4,available:8},unconvertedUomIds:[],byUnit:[],byBrand:[]}}/>);
 expect(screen.getByText(/cobertura.*incompleta/i)).toBeTruthy();
});
it('never derives a missing summary from current detail',()=>{render(<MiniSummary/>);expect(screen.getByText(/Resumen no disponible/)).toBeTruthy();});
